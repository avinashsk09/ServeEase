const mongoose = require('mongoose');
const { BOOKING_STATUSES, TIME_SLOTS } = require('../utils/constants');
const { generateBookingNumber } = require('../utils/helpers');

const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    note: { type: String, trim: true, default: '' },
    changedByRole: { type: String, enum: ['customer', 'provider', 'admin'], required: true },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingNumber: {
      type: String,
      unique: true,
      required: true,
      default: generateBookingNumber,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    // Immutable snapshot at booking time for accurate printable invoices
    serviceSnapshot: {
      title: { type: String, required: true },
      categoryName: { type: String, required: true },
      price: { type: Number, required: true },
      durationMinutes: { type: Number, required: true },
      providerBusinessName: { type: String, required: true },
    },
    scheduledDate: {
      type: Date,
      required: [true, 'Please select a service date'],
      index: true,
    },
    timeSlot: {
      type: String,
      enum: TIME_SLOTS,
      required: [true, 'Please select a preferred time slot'],
    },
    address: {
      type: String,
      required: [true, 'Service address is required'],
      trim: true,
      minlength: [8, 'Please enter a complete service address'],
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    contactPhone: {
      type: String,
      required: [true, 'Contact phone number is required'],
      trim: true,
      maxlength: [20, 'Phone number is too long'],
    },
    customerNotes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    providerNote: {
      type: String,
      trim: true,
      maxlength: [500, 'Provider note cannot exceed 500 characters'],
      default: '',
    },
    pricing: {
      subtotal: { type: Number, required: true },
      taxRate: { type: Number, required: true, default: 0.18 },
      taxAmount: { type: Number, required: true },
      totalAmount: { type: Number, required: true },
    },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'Pending',
      index: true,
    },
    statusHistory: [statusHistorySchema],
    completedAt: {
      type: Date,
      default: null,
    },
    hasReview: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

bookingSchema.index({ customer: 1, createdAt: -1 });
bookingSchema.index({ provider: 1, status: 1, scheduledDate: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
