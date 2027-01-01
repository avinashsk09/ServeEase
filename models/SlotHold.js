const mongoose = require('mongoose');

const slotHoldSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    scheduledDate: {
      type: Date,
      required: true,
    },
    timeSlot: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 0 }, // Auto-expire via MongoDB TTL index
    },
  },
  { timestamps: true }
);

slotHoldSchema.index(
  { provider: 1, scheduledDate: 1, timeSlot: 1 },
  { unique: true, name: 'uniq_active_slot_hold' }
);

module.exports = mongoose.model('SlotHold', slotHoldSchema);
