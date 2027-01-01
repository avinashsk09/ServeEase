const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const User = require('../models/User');
const Notification = require('../models/Notification');
const SlotHold = require('../models/SlotHold');
const { dispatchBookingEvent } = require('../services/notificationDispatcher');
const razorpayService = require('../services/razorpayService');
const { TIME_SLOTS } = require('../utils/constants');

async function notifySafe(payload) {
  try {
    await Notification.create(payload);
  } catch (err) {
    console.warn('[Notification] Failed to create notification:', err.message);
  }
}
const {
  PROVIDER_TRANSITIONS,
  CUSTOMER_CANCELLABLE_STATUSES,
  BOOKING_STATUSES,
  TAX_RATE,
} = require('../utils/constants');

async function recalculateRatings(serviceId, providerId) {
  const [svcAgg, provAgg] = await Promise.all([
    Review.aggregate([
      { $match: { service: new mongoose.Types.ObjectId(serviceId) } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),
    Review.aggregate([
      { $match: { provider: new mongoose.Types.ObjectId(providerId) } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),
  ]);

  await Promise.all([
    Service.findByIdAndUpdate(serviceId, {
      ratingAvg: svcAgg.length ? Math.round(svcAgg[0].avg * 10) / 10 : 0,
      ratingCount: svcAgg.length ? svcAgg[0].count : 0,
    }),
    User.findByIdAndUpdate(providerId, {
      'providerProfile.ratingAvg': provAgg.length ? Math.round(provAgg[0].avg * 10) / 10 : 0,
      'providerProfile.ratingCount': provAgg.length ? provAgg[0].count : 0,
    }),
  ]);
}

function canViewBooking(booking, session) {
  if (!session || !session.userId) return false;
  if (session.userRole === 'admin') return true;
  if (session.userRole === 'customer' && booking.customer._id.toString() === session.userId) return true;
  if (session.userRole === 'provider' && booking.provider._id.toString() === session.userId) return true;
  return false;
}

/**
 * POST /bookings — Customer creates a booking request
 */
exports.createBooking = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    const serviceId = req.body.serviceId;
    if (!mongoose.Types.ObjectId.isValid(serviceId)) {
      req.flash('error', 'Invalid service selected.');
      return res.redirect('/services');
    }

    if (!errors.isEmpty()) {
      req.flash('error', errors.array()[0].msg);
      return res.redirect(`/services/${serviceId}`);
    }

    const service = await Service.findById(serviceId)
      .populate('category', 'name')
      .populate('provider', 'name isActive providerProfile');

    if (
      !service ||
      !service.isAvailable ||
      !service.provider ||
      !service.provider.isActive ||
      service.provider.providerProfile.approvalStatus !== 'approved'
    ) {
      req.flash('error', 'This service is not currently available for booking.');
      return res.redirect('/services');
    }

    const scheduledDate = new Date(`${req.body.scheduledDate}T00:00:00.000Z`);

    // Idempotency guard: prevent duplicate active bookings on double-click / retries
    const duplicate = await Booking.findOne({
      customer: req.session.userId,
      service: service._id,
      scheduledDate,
      timeSlot: req.body.timeSlot,
      status: { $in: ['Pending', 'Accepted', 'In Progress'] },
    }).lean();
    if (duplicate) {
      req.flash('info', `You already have an active booking (${duplicate.bookingNumber}) for this slot.`);
      return res.redirect(`/bookings/${duplicate._id}`);
    }

    const subtotal = service.price;
    const taxAmount = Math.round(subtotal * TAX_RATE);
    const totalAmount = subtotal + taxAmount;

    const booking = await Booking.create({
      customer: req.session.userId,
      provider: service.provider._id,
      service: service._id,
      serviceSnapshot: {
        title: service.title,
        categoryName: service.category.name,
        price: service.price,
        durationMinutes: service.durationMinutes,
        providerBusinessName: service.provider.providerProfile.businessName || service.provider.name,
      },
      scheduledDate,
      timeSlot: req.body.timeSlot,
      address: req.body.address,
      contactPhone: req.body.contactPhone,
      customerNotes: req.body.customerNotes || '',
      pricing: {
        subtotal,
        taxRate: TAX_RATE,
        taxAmount,
        totalAmount,
      },
      status: 'Pending',
      statusHistory: [
        {
          status: 'Pending',
          note: 'Booking request submitted by customer.',
          changedByRole: 'customer',
        },
      ],
    });

    await notifySafe({
      recipient: service.provider._id,
      type: 'booking_created',
      title: `New Booking ${booking.bookingNumber}`,
      message: `${service.title} requested for ${req.body.scheduledDate} (${req.body.timeSlot}).`,
      link: `/bookings/${booking._id}`,
    });

    req.flash('success', `Booking ${booking.bookingNumber} submitted! Waiting for provider confirmation.`);
    return res.redirect(`/bookings/${booking._id}`);
  } catch (err) {
    // Handle MongoDB unique partial index conflict (concurrent double-booking race condition)
    if (err && err.code === 11000) {
      if (req.xhr || (req.get('Accept') || '').includes('application/json')) {
        return res.status(409).json({
          error: 'This time slot was just reserved by another customer. Please pick a different slot.',
        });
      }
      req.flash('error', 'This time slot was just reserved by another customer. Please choose another available slot.');
      return res.redirect(req.body && req.body.serviceId ? `/services/${req.body.serviceId}` : '/services');
    }
    return next(err);
  }
};

/**
 * GET /bookings/availability?providerId=...&date=YYYY-MM-DD
 * Returns free vs. booked/held time slots for a provider on a date.
 */
exports.getAvailability = async (req, res, next) => {
  try {
    const { providerId, date } = req.query;
    if (!providerId || !mongoose.Types.ObjectId.isValid(providerId) || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({ error: 'Valid providerId and date (YYYY-MM-DD) are required.' });
    }

    const scheduledDate = new Date(`${date}T00:00:00.000Z`);
    const now = new Date();

    const [activeBookings, activeHolds] = await Promise.all([
      Booking.find({
        provider: providerId,
        scheduledDate,
        status: { $in: ['Pending', 'Accepted', 'In Progress'] },
      })
        .select('timeSlot')
        .lean(),
      SlotHold.find({
        provider: providerId,
        scheduledDate,
        expiresAt: { $gt: now },
      })
        .select('timeSlot')
        .lean(),
    ]);

    const bookedSet = new Set(activeBookings.map((b) => b.timeSlot));
    const heldSet = new Set(activeHolds.map((h) => h.timeSlot));

    const slots = TIME_SLOTS.map((slot) => ({
      slot,
      available: !bookedSet.has(slot) && !heldSet.has(slot),
      reason: bookedSet.has(slot) ? 'booked' : heldSet.has(slot) ? 'held' : null,
    }));

    return res.json({ providerId, date, slots });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /bookings/:id/payment/order — Create Razorpay Test Mode order server-side
 */
exports.createPaymentOrder = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    const booking = await Booking.findById(req.params.id);
    if (!booking || booking.customer.toString() !== req.session.userId) {
      return res.status(404).json({ error: 'Booking not found or access denied.' });
    }
    if (booking.payment && booking.payment.status === 'PAID') {
      return res.status(409).json({ error: 'This booking is already paid.' });
    }

    const order = await razorpayService.createOrder({
      amountInRupees: booking.pricing.totalAmount,
      receipt: booking.bookingNumber,
      notes: { bookingId: booking._id.toString(), bookingNumber: booking.bookingNumber },
    });

    booking.payment.mode = 'online_razorpay';
    booking.payment.status = 'PENDING';
    booking.payment.razorpayOrderId = order.id;
    await booking.save();

    return res.json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID, // Public key only — secret never leaves server
      bookingNumber: booking.bookingNumber,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /bookings/:id/payment/verify — Verify Razorpay checkout signature server-side
 */
exports.verifyPayment = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Booking not found.' });
    }
    const booking = await Booking.findById(req.params.id)
      .populate('customer', 'name email phone')
      .populate('provider', 'name email phone');

    if (!booking || booking.customer._id.toString() !== req.session.userId) {
      return res.status(404).json({ error: 'Booking not found or access denied.' });
    }
    if (booking.payment && booking.payment.status === 'PAID') {
      return res.json({ ok: true, status: 'PAID', alreadyProcessed: true });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
    const isValid = razorpayService.verifyPaymentSignature({
      orderId: razorpay_order_id || booking.payment.razorpayOrderId,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!isValid) {
      booking.payment.status = 'FAILED';
      await booking.save();
      return res.status(400).json({ error: 'Payment signature verification failed.' });
    }

    booking.payment.mode = 'online_razorpay';
    booking.payment.status = 'PAID';
    booking.payment.razorpayOrderId = razorpay_order_id || booking.payment.razorpayOrderId;
    booking.payment.razorpayPaymentId = razorpay_payment_id;
    booking.payment.razorpaySignature = razorpay_signature;
    booking.payment.paidAt = new Date();
    booking.statusHistory.push({
      status: booking.status,
      note: `Online payment verified (${razorpay_payment_id}).`,
      changedByRole: 'customer',
    });
    await booking.save();

    dispatchBookingEvent({
      booking,
      eventType: 'payment_confirmed',
      recipientEmail: booking.customer.email,
      recipientPhone: booking.contactPhone,
      subject: `Payment Confirmed — ${booking.bookingNumber}`,
      message: `Your payment of ₹${booking.pricing.totalAmount} (Ref: ${razorpay_payment_id}) has been verified.`,
      invoiceUrl: `/bookings/${booking._id}/invoice`,
    }).catch(() => {});

    return res.json({ ok: true, status: 'PAID', paymentId: razorpay_payment_id });
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /api/webhooks/razorpay — Idempotent server-to-server webhook verification
 */
exports.razorpayWebhook = async (req, res) => {
  try {
    const signature = req.get('x-razorpay-signature');
    const rawBody = req.rawBody || '';
    if (!razorpayService.verifyWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const event = req.body;
    if (event && event.event === 'payment.captured' && event.payload && event.payload.payment) {
      const entity = event.payload.payment.entity;
      const orderId = entity.order_id;
      const paymentId = entity.id;

      const booking = await Booking.findOne({ 'payment.razorpayOrderId': orderId })
        .populate('customer', 'email phone');
      if (booking && booking.payment.status !== 'PAID') {
        booking.payment.status = 'PAID';
        booking.payment.razorpayPaymentId = paymentId;
        booking.payment.paidAt = new Date();
        booking.statusHistory.push({
          status: booking.status,
          note: `Payment captured via Razorpay webhook (${paymentId}).`,
          changedByRole: 'admin',
        });
        await booking.save();

        dispatchBookingEvent({
          booking,
          eventType: 'payment_confirmed',
          recipientEmail: booking.customer && booking.customer.email,
          recipientPhone: booking.contactPhone,
          subject: `Payment Confirmed — ${booking.bookingNumber}`,
          message: `Your payment of ₹${booking.pricing.totalAmount} has been confirmed.`,
          invoiceUrl: `/bookings/${booking._id}/invoice`,
        }).catch(() => {});
      }
    }

    return res.json({ received: true });
  } catch (err) {
    console.error('[Razorpay Webhook]', err.message);
    return res.status(500).json({ error: 'Webhook processing error.' });
  }
};

/**
 * GET /bookings/:id — Booking detail with role-aware actions & review form
 */
exports.showBooking = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Booking not found.');
      err.status = 404;
      return next(err);
    }

    const booking = await Booking.findById(req.params.id)
      .populate('customer', 'name email phone city address')
      .populate('provider', 'name email phone city providerProfile')
      .populate('service', 'title')
      .lean();

    if (!booking || !canViewBooking(booking, req.session)) {
      const err = new Error('Booking not found or access denied.');
      err.status = 404;
      return next(err);
    }

    const review = await Review.findOne({ booking: booking._id }).lean();

    res.render('bookings/detail', {
      title: `Booking ${booking.bookingNumber}`,
      activePage: 'bookings',
      booking,
      review,
      allowedProviderTransitions: PROVIDER_TRANSITIONS[booking.status] || [],
      canCustomerCancel:
        req.session.userRole === 'customer' && CUSTOMER_CANCELLABLE_STATUSES.includes(booking.status),
      allStatuses: BOOKING_STATUSES,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /bookings/:id/status — Strict role-aware lifecycle update
 */
exports.updateStatus = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Booking not found.');
      err.status = 404;
      return next(err);
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      const err = new Error('Booking not found.');
      err.status = 404;
      return next(err);
    }

    const targetStatus = req.body.status;
    const note = (req.body.note || '').trim();
    const role = req.session.userRole;

    if (!BOOKING_STATUSES.includes(targetStatus)) {
      req.flash('error', 'Invalid booking status.');
      return res.redirect(`/bookings/${booking._id}`);
    }

    if (role === 'customer') {
      if (booking.customer.toString() !== req.session.userId) {
        const err = new Error('Access denied.');
        err.status = 403;
        return next(err);
      }
      if (targetStatus !== 'Cancelled' || !CUSTOMER_CANCELLABLE_STATUSES.includes(booking.status)) {
        req.flash('error', 'You can only cancel bookings that are Pending or Accepted.');
        return res.redirect(`/bookings/${booking._id}`);
      }
    } else if (role === 'provider') {
      if (booking.provider.toString() !== req.session.userId) {
        const err = new Error('Access denied.');
        err.status = 403;
        return next(err);
      }
      const allowed = PROVIDER_TRANSITIONS[booking.status] || [];
      if (!allowed.includes(targetStatus)) {
        req.flash('error', `Cannot move booking from ${booking.status} to ${targetStatus}.`);
        return res.redirect(`/bookings/${booking._id}`);
      }
      if (note) booking.providerNote = note;
    } else if (role !== 'admin') {
      const err = new Error('Access denied.');
      err.status = 403;
      return next(err);
    }

    booking.status = targetStatus;
    if (targetStatus === 'Completed' && !booking.completedAt) {
      booking.completedAt = new Date();
    }
    booking.statusHistory.push({
      status: targetStatus,
      note: note || `Status changed to ${targetStatus} by ${role}.`,
      changedByRole: role,
    });

    await booking.save();

    const notifyRecipient = role === 'customer' ? booking.provider : booking.customer;
    await notifySafe({
      recipient: notifyRecipient,
      type: 'booking_status',
      title: `Booking ${booking.bookingNumber}: ${targetStatus}`,
      message: note || `Status updated to "${targetStatus}" by ${role}.`,
      link: `/bookings/${booking._id}`,
    });

    // Fire-and-forget idempotent email/WhatsApp dispatch
    const recipientUser = await User.findById(notifyRecipient).select('email phone').lean();
    if (recipientUser) {
      dispatchBookingEvent({
        booking,
        eventType: `status_${targetStatus.toLowerCase().replace(/\s+/g, '_')}`,
        recipientEmail: recipientUser.email,
        recipientPhone: recipientUser.phone,
        subject: `Booking ${booking.bookingNumber} is now ${targetStatus}`,
        message: note || `Your booking status has been updated to "${targetStatus}" by ${role}.`,
        invoiceUrl: `/bookings/${booking._id}/invoice`,
      }).catch(() => {});
    }

    req.flash('success', `Booking ${booking.bookingNumber} updated to "${targetStatus}".`);
    return res.redirect(`/bookings/${booking._id}`);
  } catch (err) {
    return next(err);
  }
};

/**
 * POST /bookings/:id/review — Customer submits verified review for completed booking
 */
exports.submitReview = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Booking not found.');
      err.status = 404;
      return next(err);
    }

    const booking = await Booking.findById(req.params.id);
    if (!booking || booking.customer.toString() !== req.session.userId) {
      const err = new Error('Booking not found or access denied.');
      err.status = 404;
      return next(err);
    }

    if (booking.status !== 'Completed') {
      req.flash('error', 'You can only review bookings after they are Completed.');
      return res.redirect(`/bookings/${booking._id}`);
    }

    if (!errors.isEmpty()) {
      req.flash('error', errors.array()[0].msg);
      return res.redirect(`/bookings/${booking._id}`);
    }

    const existing = await Review.findOne({ booking: booking._id });
    if (existing) {
      req.flash('info', 'You have already submitted a review for this booking.');
      return res.redirect(`/bookings/${booking._id}`);
    }

    await Review.create({
      booking: booking._id,
      customer: req.session.userId,
      provider: booking.provider,
      service: booking.service,
      rating: Number(req.body.rating),
      comment: req.body.comment || '',
    });

    booking.hasReview = true;
    await booking.save();

    await recalculateRatings(booking.service, booking.provider);
    req.flash('success', 'Thank you! Your review and rating have been published.');
    return res.redirect(`/bookings/${booking._id}`);
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /bookings/:id/invoice — Printable HTML/PDF Invoice
 */
exports.showInvoice = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      const err = new Error('Invoice not found.');
      err.status = 404;
      return next(err);
    }

    const booking = await Booking.findById(req.params.id)
      .populate('customer', 'name email phone city address')
      .populate('provider', 'name email phone city address providerProfile')
      .lean();

    if (!booking || !canViewBooking(booking, req.session)) {
      const err = new Error('Invoice not found or access denied.');
      err.status = 404;
      return next(err);
    }

    res.render('bookings/invoice', {
      title: `Invoice ${booking.bookingNumber}`,
      booking,
    });
  } catch (err) {
    return next(err);
  }
};
