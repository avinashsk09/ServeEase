/**
 * Opt-in, idempotent demo seed script for ServeEase.
 *
 * SAFETY GUARD: Refuses to execute unless ALLOW_DEMO_SEED=true is explicitly set.
 * Usage:
 *   ALLOW_DEMO_SEED=true npm run seed:demo
 *   ALLOW_DEMO_SEED=true node scripts/seed-demo.js --reset   # removes only demo accounts & their records
 */
require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const { TAX_RATE, TIME_SLOTS } = require('../utils/constants');

if (process.env.ALLOW_DEMO_SEED !== 'true') {
  console.error('[seed-demo] Aborted: Set ALLOW_DEMO_SEED=true explicitly to run demo seeding.');
  process.exit(1);
}

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'DemoPass123!';
const DEMO_EMAILS = {
  admin: 'admin.demo@serveease.local',
  customer: 'customer.demo@serveease.local',
  provider: 'provider.demo@serveease.local',
};

const CORE_CATEGORIES = [
  { name: 'AC Repair', slug: 'ac-repair', description: 'Servicing, gas refill, coil jet cleaning, and cooling diagnostics.' },
  { name: 'Plumbing', slug: 'plumbing', description: 'Tap repairs, leak fixes, pipe fittings, and bathroom installations.' },
  { name: 'Electrical', slug: 'electrical', description: 'Switchboards, fans, wiring checks, and MCB safety upgrades.' },
  { name: 'Cleaning', slug: 'cleaning', description: 'Deep home cleaning, kitchen degreasing, and bathroom sanitization.' },
  { name: 'Painting', slug: 'painting', description: 'Interior repainting, waterproofing coats, and touch-up finishes.' },
  { name: 'Computer Repair', slug: 'computer-repair', description: 'SSD/RAM upgrades, OS tune-ups, and hardware troubleshooting.' },
];

async function run() {
  await connectDB();

  const isReset = process.argv.includes('--reset');
  if (isReset) {
    const demoUsers = await User.find({ email: { $in: Object.values(DEMO_EMAILS) } }).select('_id').lean();
    const demoIds = demoUsers.map((u) => u._id);
    await Promise.all([
      Review.deleteMany({ $or: [{ customer: { $in: demoIds } }, { provider: { $in: demoIds } }] }),
      Booking.deleteMany({ $or: [{ customer: { $in: demoIds } }, { provider: { $in: demoIds } }] }),
      Service.deleteMany({ provider: { $in: demoIds } }),
      User.deleteMany({ _id: { $in: demoIds } }),
    ]);
    console.log('[seed-demo] Reset complete — removed only *.demo@serveease.local records.');
    await mongoose.disconnect();
    return;
  }

  // Upsert core categories
  const catMap = {};
  for (const cat of CORE_CATEGORIES) {
    const doc = await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $setOnInsert: { ...cat, isActive: true } },
      { upsert: true, new: true }
    );
    catMap[cat.slug] = doc;
  }

  // Upsert demo users idempotently
  async function ensureUser(email, data) {
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({ email, password: DEMO_PASSWORD, ...data });
    }
    return user;
  }

  const admin = await ensureUser(DEMO_EMAILS.admin, {
    name: 'Demo Admin',
    role: 'admin',
    city: 'Bengaluru',
    phone: '+91 90000 00001',
  });

  const customer = await ensureUser(DEMO_EMAILS.customer, {
    name: 'Demo Customer',
    role: 'customer',
    city: 'Bengaluru',
    phone: '+91 90000 00002',
    address: '42 Demo Residency, Indiranagar, Bengaluru',
  });

  const provider = await ensureUser(DEMO_EMAILS.provider, {
    name: 'Demo Technician',
    role: 'provider',
    city: 'Bengaluru',
    phone: '+91 90000 00003',
    providerProfile: {
      businessName: 'DemoCare Services',
      specialty: 'AC Repair & Maintenance',
      bio: 'Sample approved provider account for portfolio demonstrations.',
      experienceYears: 5,
      approvalStatus: 'approved',
      ratingAvg: 4.8,
      ratingCount: 1,
    },
  });

  // Ensure demo service exists
  let service = await Service.findOne({ provider: provider._id, title: 'Split AC Inspection & Deep Cleaning (Demo)' });
  if (!service) {
    service = await Service.create({
      provider: provider._id,
      category: catMap['ac-repair']._id,
      title: 'Split AC Inspection & Deep Cleaning (Demo)',
      description: 'Sample service listing showing transparent pricing, slot locks, and GST invoice generation.',
      price: 799,
      durationMinutes: 75,
      serviceArea: 'Bengaluru',
      isAvailable: true,
      ratingAvg: 4.8,
      ratingCount: 1,
    });
  }

  // Ensure one completed sample booking exists for invoice & analytics showcase
  const existingBooking = await Booking.findOne({ customer: customer._id, provider: provider._id });
  if (!existingBooking) {
    const subtotal = service.price;
    const taxAmount = Math.round(subtotal * TAX_RATE);
    const completedDate = new Date();
    completedDate.setDate(completedDate.getDate() - 2);
    completedDate.setUTCHours(0, 0, 0, 0);

    const booking = await Booking.create({
      customer: customer._id,
      provider: provider._id,
      service: service._id,
      serviceSnapshot: {
        title: service.title,
        categoryName: catMap['ac-repair'].name,
        price: service.price,
        durationMinutes: service.durationMinutes,
        providerBusinessName: provider.providerProfile.businessName,
      },
      scheduledDate: completedDate,
      timeSlot: TIME_SLOTS[1],
      address: customer.address,
      contactPhone: customer.phone,
      customerNotes: 'Demo completed booking for GST invoice & analytics preview.',
      pricing: { subtotal, taxRate: TAX_RATE, taxAmount, totalAmount: subtotal + taxAmount },
      payment: {
        mode: 'online_razorpay',
        status: 'PAID',
        razorpayOrderId: 'order_demo_preview',
        razorpayPaymentId: 'pay_demo_preview',
        paidAt: completedDate,
      },
      status: 'Completed',
      completedAt: completedDate,
      hasReview: true,
      statusHistory: [
        { status: 'Pending', note: 'Demo booking created.', changedByRole: 'customer' },
        { status: 'Completed', note: 'Demo job completed & marked paid.', changedByRole: 'provider' },
      ],
    });

    await Review.findOneAndUpdate(
      { booking: booking._id },
      {
        $setOnInsert: {
          booking: booking._id,
          customer: customer._id,
          provider: provider._id,
          service: service._id,
          rating: 5,
          comment: 'Sample verified review created by scripts/seed-demo.js.',
        },
      },
      { upsert: true }
    );
  }

  console.log('[seed-demo] Demo environment ready:');
  console.log(`  Admin:    ${admin.email}`);
  console.log(`  Customer: ${customer.email}`);
  console.log(`  Provider: ${provider.email}`);
  console.log('  Password: (from DEMO_PASSWORD env or default DemoPass123!)');
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('[seed-demo] Failed:', err.message);
  process.exit(1);
});
