const mongoose = require('mongoose');

const notificationDeliverySchema = new mongoose.Schema(
  {
    eventKey: {
      type: String,
      required: true,
      unique: true, // Prevents duplicate sends on retries
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
      index: true,
    },
    channel: {
      type: String,
      enum: ['email', 'whatsapp'],
      required: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    recipient: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ['sent', 'failed', 'skipped_unconfigured'],
      required: true,
    },
    providerMessageId: {
      type: String,
      default: '',
    },
    attempts: {
      type: Number,
      default: 1,
    },
    lastError: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('NotificationDelivery', notificationDeliverySchema);
