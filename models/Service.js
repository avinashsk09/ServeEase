const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    provider: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: [true, 'Please select a service category'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Service title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Service description is required'],
      trim: true,
      minlength: [10, 'Please provide a brief description (at least 10 characters)'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    price: {
      type: Number,
      required: [true, 'Service charge is required'],
      min: [50, 'Minimum service charge is ₹50'],
      max: [500000, 'Service charge exceeds allowed maximum'],
    },
    durationMinutes: {
      type: Number,
      required: [true, 'Estimated duration is required'],
      min: [15, 'Duration must be at least 15 minutes'],
      max: [1440, 'Duration cannot exceed 24 hours'],
      default: 60,
    },
    serviceArea: {
      type: String,
      trim: true,
      maxlength: [100, 'Service area cannot exceed 100 characters'],
      default: '',
    },
    highlights: {
      type: String,
      trim: true,
      maxlength: [500, 'Highlights cannot exceed 500 characters'],
      default: '',
    },
    isAvailable: {
      type: Boolean,
      default: true,
      index: true,
    },
    ratingAvg: {
      type: Number,
      min: 0,
      max: 5,
      default: 0,
    },
    ratingCount: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  { timestamps: true }
);

serviceSchema.index({ category: 1, isAvailable: 1, price: 1 });
serviceSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Service', serviceSchema);
