const { body } = require('express-validator');
const { TIME_SLOTS } = require('../utils/constants');

const registerCustomerValidation = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Full name must be 2–80 characters.'),
  body('email').trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail({ gmail_remove_dots: false }),
  body('phone').trim().isLength({ min: 7, max: 20 }).withMessage('Enter a valid phone number.'),
  body('city').optional({ checkFalsy: true }).trim().isLength({ max: 60 }).withMessage('City is too long.'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters.'),
  body('confirmPassword').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match.'),
];

const registerProviderValidation = [
  ...registerCustomerValidation,
  body('businessName').trim().isLength({ min: 2, max: 100 }).withMessage('Business name must be 2–100 characters.'),
  body('specialty').trim().isLength({ min: 2, max: 100 }).withMessage('Please enter your primary service specialty.'),
  body('experienceYears').isInt({ min: 0, max: 60 }).withMessage('Experience must be 0–60 years.'),
  body('bio').optional({ checkFalsy: true }).trim().isLength({ max: 1000 }).withMessage('Bio cannot exceed 1000 characters.'),
];

const loginValidation = [
  body('email').trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail({ gmail_remove_dots: false }),
  body('password').notEmpty().withMessage('Password is required.'),
];

const categoryValidation = [
  body('name').trim().isLength({ min: 2, max: 60 }).withMessage('Category name must be 2–60 characters.'),
  body('description').optional({ checkFalsy: true }).trim().isLength({ max: 300 }).withMessage('Description cannot exceed 300 characters.'),
];

const serviceValidation = [
  body('title').trim().isLength({ min: 3, max: 120 }).withMessage('Service title must be 3–120 characters.'),
  body('category').notEmpty().withMessage('Please choose a category.'),
  body('description').trim().isLength({ min: 10, max: 2000 }).withMessage('Description must be at least 10 characters.'),
  body('price').isFloat({ min: 50, max: 500000 }).withMessage('Price must be between ₹50 and ₹5,00,000.'),
  body('durationMinutes').isInt({ min: 15, max: 1440 }).withMessage('Duration must be 15–1440 minutes.'),
  body('serviceArea').optional({ checkFalsy: true }).trim().isLength({ max: 100 }).withMessage('Service area is too long.'),
];

const bookingValidation = [
  body('scheduledDate').notEmpty().withMessage('Please select a date.').isISO8601().withMessage('Invalid date selected.'),
  body('timeSlot').isIn(TIME_SLOTS).withMessage('Please select a valid time slot.'),
  body('address').trim().isLength({ min: 8, max: 300 }).withMessage('Please enter a complete service address (min. 8 characters).'),
  body('contactPhone').trim().isLength({ min: 7, max: 20 }).withMessage('Please enter a valid contact phone number.'),
  body('customerNotes').optional({ checkFalsy: true }).trim().isLength({ max: 500 }).withMessage('Notes cannot exceed 500 characters.'),
];

const reviewValidation = [
  body('rating').isInt({ min: 1, max: 5 }).withMessage('Please select a rating between 1 and 5 stars.'),
  body('comment').optional({ checkFalsy: true }).trim().isLength({ max: 1000 }).withMessage('Review cannot exceed 1000 characters.'),
];

const profileValidation = [
  body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Full name must be 2–80 characters.'),
  body('phone').optional({ checkFalsy: true }).trim().isLength({ max: 20 }).withMessage('Phone number is too long.'),
  body('address').optional({ checkFalsy: true }).trim().isLength({ max: 250 }).withMessage('Address is too long.'),
  body('city').optional({ checkFalsy: true }).trim().isLength({ max: 60 }).withMessage('City is too long.'),
];

module.exports = {
  registerCustomerValidation,
  registerProviderValidation,
  loginValidation,
  categoryValidation,
  serviceValidation,
  bookingValidation,
  reviewValidation,
  profileValidation,
};
