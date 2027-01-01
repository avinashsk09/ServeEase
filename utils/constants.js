const ROLES = {
  ADMIN: 'admin',
  CUSTOMER: 'customer',
  PROVIDER: 'provider',
};

const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'];

const BOOKING_STATUSES = [
  'Pending',
  'Accepted',
  'Rejected',
  'In Progress',
  'Completed',
  'Cancelled',
];

const TIME_SLOTS = [
  '08:00 AM – 10:00 AM',
  '10:00 AM – 12:00 PM',
  '12:00 PM – 02:00 PM',
  '02:00 PM – 04:00 PM',
  '04:00 PM – 06:00 PM',
  '06:00 PM – 08:00 PM',
];

// Valid server-enforced booking status transitions
const PROVIDER_TRANSITIONS = {
  Pending: ['Accepted', 'Rejected'],
  Accepted: ['In Progress', 'Cancelled'],
  'In Progress': ['Completed'],
  Rejected: [],
  Completed: [],
  Cancelled: [],
};

const CUSTOMER_CANCELLABLE_STATUSES = ['Pending', 'Accepted'];

const TAX_RATE = 0.18; // 18% GST for itemized printable invoices

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'rating_desc', label: 'Highest Rated' },
];

module.exports = {
  ROLES,
  APPROVAL_STATUSES,
  BOOKING_STATUSES,
  TIME_SLOTS,
  PROVIDER_TRANSITIONS,
  CUSTOMER_CANCELLABLE_STATUSES,
  TAX_RATE,
  SORT_OPTIONS,
};
