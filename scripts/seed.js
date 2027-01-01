require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const { TAX_RATE } = require('../utils/constants');

function dayOffset(days) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

async function seed() {
  await connectDB();

  // Clear existing data so seed is cleanly repeatable
  await Promise.all([
    Review.deleteMany({}),
    Booking.deleteMany({}),
    Service.deleteMany({}),
    Category.deleteMany({}),
    User.deleteMany({}),
  ]);

  // 1. Seed Users (1 Admin, 2 Customers, 3 Approved Providers, 1 Pending Provider)
  const [admin, cust1, cust2, prov1, prov2, prov3, provPending] = await User.create([
    {
      name: 'Vikram Deshmukh',
      email: 'admin@serveease.com',
      password: 'Password123!',
      role: 'admin',
      phone: '+91 98200 00001',
      city: 'Bengaluru',
    },
    {
      name: 'Ananya Iyer',
      email: 'ananya@example.com',
      password: 'Password123!',
      role: 'customer',
      phone: '+91 98450 11223',
      address: '42 Indiranagar 100 Feet Road, Apt 4B',
      city: 'Bengaluru',
    },
    {
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      password: 'Password123!',
      role: 'customer',
      phone: '+91 98111 44556',
      address: '18 Koramangala 4th Block, Flat 202',
      city: 'Bengaluru',
    },
    {
      name: 'Rajesh Kumar',
      email: 'rajesh.pro@serveease.com',
      password: 'Password123!',
      role: 'provider',
      phone: '+91 98801 22334',
      city: 'Bengaluru',
      providerProfile: {
        businessName: 'CoolFlow & Spark Works',
        specialty: 'AC Repair & Electrical',
        bio: 'Certified HVAC and licensed residential electrician with 9 years of transparent, mess-free home servicing.',
        experienceYears: 9,
        approvalStatus: 'approved',
        ratingAvg: 4.8,
        ratingCount: 2,
      },
    },
    {
      name: 'Suresh Nair',
      email: 'suresh.pro@serveease.com',
      password: 'Password123!',
      role: 'provider',
      phone: '+91 99002 33445',
      city: 'Bengaluru',
      providerProfile: {
        businessName: 'AquaFix Home Plumbing',
        specialty: 'Plumbing & Painting',
        bio: 'Specializing in leak detection, bathroom fittings, and smooth interior wall repaints with dust-free cleanup.',
        experienceYears: 7,
        approvalStatus: 'approved',
        ratingAvg: 5.0,
        ratingCount: 1,
      },
    },
    {
      name: 'Priya Menon',
      email: 'priya.pro@serveease.com',
      password: 'Password123!',
      role: 'provider',
      phone: '+91 97410 55667',
      city: 'Bengaluru',
      providerProfile: {
        businessName: 'BrightSpace & Tech Care',
        specialty: 'Deep Cleaning & Computer Repair',
        bio: 'Eco-friendly home deep cleaning specialists plus rapid laptop diagnostics, SSD upgrades, and OS optimization.',
        experienceYears: 6,
        approvalStatus: 'approved',
        ratingAvg: 4.5,
        ratingCount: 1,
      },
    },
    {
      name: 'Karan Verma',
      email: 'karan.pending@serveease.com',
      password: 'Password123!',
      role: 'provider',
      phone: '+91 96550 77889',
      city: 'Bengaluru',
      providerProfile: {
        businessName: 'Verma Rapid Fixes',
        specialty: 'Electrical & Appliances',
        bio: 'Experienced appliance technician awaiting admin approval to start accepting bookings.',
        experienceYears: 4,
        approvalStatus: 'pending',
      },
    },
  ]);

  // 2. Seed all 6 Core Categories from Major Project Document
  const categories = await Category.create([
    { name: 'Plumbing', description: 'Leak repairs, tap fittings, pipe cleaning & bathroom installations.', icon: 'droplet' },
    { name: 'Electrical', description: 'Switchboard repair, fan/light installation, wiring & safety checks.', icon: 'zap' },
    { name: 'AC Repair', description: 'Split & window AC servicing, gas refilling, deep jet cleaning & diagnostics.', icon: 'wind' },
    { name: 'Cleaning', description: 'Full home deep cleaning, kitchen degreasing & sofa sanitization.', icon: 'sparkles' },
    { name: 'Painting', description: 'Interior wall repainting, touch-ups, texture finishes & waterproofing.', icon: 'brush' },
    { name: 'Computer Repair', description: 'Laptop diagnostics, SSD/RAM upgrades, OS setup & virus removal.', icon: 'laptop' },
  ]);

  const catByName = Object.fromEntries(categories.map((c) => [c.name, c]));

  // 3. Seed 9 Realistic Services across all 6 Categories
  const services = await Service.create([
    {
      provider: prov1._id,
      category: catByName['AC Repair']._id,
      title: 'Split AC Deep Jet Cleaning & Inspection',
      description: 'Complete foam-jet cleaning of indoor coils, outdoor condenser wash, drain pipe flush, cooling efficiency check, and gas pressure diagnostics.',
      price: 799,
      durationMinutes: 75,
      serviceArea: 'All Bengaluru Areas',
      highlights: '30-day service warranty • No hidden charges • Mess-free jacket wash',
      ratingAvg: 4.8,
      ratingCount: 2,
    },
    {
      provider: prov1._id,
      category: catByName['Electrical']._id,
      title: 'Ceiling Fan & Switchboard Repair Package',
      description: 'Diagnosis and replacement of faulty capacitors, regulators, modular switches, and safe earthing inspection for up to 3 fixtures.',
      price: 499,
      durationMinutes: 60,
      serviceArea: 'Indiranagar, Koramangala, HSR',
      highlights: 'Licensed electrician • Genuine ISI spares extra at MRP',
      ratingAvg: 0,
      ratingCount: 0,
    },
    {
      provider: prov1._id,
      category: catByName['AC Repair']._id,
      title: 'AC Gas Refilling & Leak Seal',
      description: 'Nitrogen pressure test to pinpoint leaks, copper joint brazing, vacuuming, and full R32/R410A refrigerant top-up.',
      price: 2199,
      durationMinutes: 120,
      serviceArea: 'All Bengaluru Areas',
      highlights: '60-day cooling guarantee • Digital manifold reading shown',
      ratingAvg: 0,
      ratingCount: 0,
    },
    {
      provider: prov2._id,
      category: catByName['Plumbing']._id,
      title: 'Bathroom Tap, Mixer & Leak Repair',
      description: 'Fix dripping faucets, flush tanks, showerheads, and under-sink pipe joints with high-grade Teflon sealing and pressure testing.',
      price: 399,
      durationMinutes: 45,
      serviceArea: 'Indiranagar, Domlur, Whitefield',
      highlights: 'Upfront quote before spare replacement • Clean work area',
      ratingAvg: 5.0,
      ratingCount: 1,
    },
    {
      provider: prov2._id,
      category: catByName['Painting']._id,
      title: 'Single Room Express Wall Repaint',
      description: 'Two coats of premium washable emulsion paint with minor putty crack filling, masking tape protection, and full floor covering.',
      price: 3499,
      durationMinutes: 360,
      serviceArea: 'Bengaluru Central & East',
      highlights: 'Low-VOC odor-free finish • Same-day completion for 1 bedroom',
      ratingAvg: 0,
      ratingCount: 0,
    },
    {
      provider: prov3._id,
      category: catByName['Cleaning']._id,
      title: '2BHK Full Home Deep Cleaning',
      description: 'Intensive floor scrubbing, bathroom descaling, kitchen chimney degreasing, window track vacuuming, and balcony wash using eco-safe products.',
      price: 2799,
      durationMinutes: 240,
      serviceArea: 'All Bengaluru Areas',
      highlights: '3-person trained crew • Industrial microfiber & steam equipment',
      ratingAvg: 4.5,
      ratingCount: 1,
    },
    {
      provider: prov3._id,
      category: catByName['Computer Repair']._id,
      title: 'Laptop Speed Boost & OS Tune-Up',
      description: 'Full thermal paste cleanup, dust removal from cooling fan, malware sweep, startup optimization, and Windows/Linux driver updates.',
      price: 699,
      durationMinutes: 60,
      serviceArea: 'Koramangala, HSR, Indiranagar',
      highlights: 'Data-safe servicing • Doorstep diagnostics included',
      ratingAvg: 0,
      ratingCount: 0,
    },
    {
      provider: prov3._id,
      category: catByName['Computer Repair']._id,
      title: 'Desktop / Laptop SSD & RAM Upgrade',
      description: 'Hardware installation, OS cloning with zero data loss, BIOS boot verification, and read/write speed benchmark report.',
      price: 999,
      durationMinutes: 90,
      serviceArea: 'All Bengaluru Areas',
      highlights: 'Labor charge only • Bring your SSD/RAM or request parts quote',
      ratingAvg: 0,
      ratingCount: 0,
    },
    {
      provider: prov2._id,
      category: catByName['Plumbing']._id,
      title: 'Kitchen Sink Drain Unclogging',
      description: 'Mechanical snake clearing of blocked kitchen drain traps, P-trap inspection, and grease-buster flush for smooth water flow.',
      price: 449,
      durationMinutes: 45,
      serviceArea: 'All Bengaluru Areas',
      highlights: 'Non-corrosive drain clearing • 15-day blockage guarantee',
      ratingAvg: 0,
      ratingCount: 0,
    },
  ]);

  const buildPricing = (subtotal) => {
    const taxAmount = Math.round(subtotal * TAX_RATE);
    return { subtotal, taxRate: TAX_RATE, taxAmount, totalAmount: subtotal + taxAmount };
  };

  // 4. Seed 6 Bookings across all lifecycle statuses
  const [b1, b2, b3, b4] = await Booking.create([
    {
      bookingNumber: 'SRV-2026-100101',
      customer: cust1._id,
      provider: prov1._id,
      service: services[0]._id,
      serviceSnapshot: {
        title: services[0].title,
        categoryName: 'AC Repair',
        price: services[0].price,
        durationMinutes: services[0].durationMinutes,
        providerBusinessName: prov1.providerProfile.businessName,
      },
      scheduledDate: dayOffset(-7),
      timeSlot: '10:00 AM – 12:00 PM',
      address: cust1.address,
      contactPhone: cust1.phone,
      customerNotes: 'Bedroom split AC has weak airflow.',
      providerNote: 'Cleaned indoor coil and flushed drain line. Cooling restored to 16°C output.',
      pricing: buildPricing(services[0].price),
      status: 'Completed',
      completedAt: dayOffset(-7),
      hasReview: true,
      statusHistory: [
        { status: 'Pending', note: 'Booking submitted.', changedByRole: 'customer', changedAt: dayOffset(-9) },
        { status: 'Accepted', note: 'Confirmed arrival window.', changedByRole: 'provider', changedAt: dayOffset(-8) },
        { status: 'In Progress', note: 'Technician arrived on site.', changedByRole: 'provider', changedAt: dayOffset(-7) },
        { status: 'Completed', note: 'Deep jet wash completed.', changedByRole: 'provider', changedAt: dayOffset(-7) },
      ],
    },
    {
      bookingNumber: 'SRV-2026-100102',
      customer: cust1._id,
      provider: prov2._id,
      service: services[3]._id,
      serviceSnapshot: {
        title: services[3].title,
        categoryName: 'Plumbing',
        price: services[3].price,
        durationMinutes: services[3].durationMinutes,
        providerBusinessName: prov2.providerProfile.businessName,
      },
      scheduledDate: dayOffset(-4),
      timeSlot: '02:00 PM – 04:00 PM',
      address: cust1.address,
      contactPhone: cust1.phone,
      providerNote: 'Replaced worn cartridge and resealed basin mixer.',
      pricing: buildPricing(services[3].price),
      status: 'Completed',
      completedAt: dayOffset(-4),
      hasReview: true,
      statusHistory: [
        { status: 'Pending', note: 'Booking submitted.', changedByRole: 'customer', changedAt: dayOffset(-5) },
        { status: 'Accepted', note: 'Slot confirmed.', changedByRole: 'provider', changedAt: dayOffset(-5) },
        { status: 'Completed', note: 'Leak resolved completely.', changedByRole: 'provider', changedAt: dayOffset(-4) },
      ],
    },
    {
      bookingNumber: 'SRV-2026-100103',
      customer: cust2._id,
      provider: prov3._id,
      service: services[5]._id,
      serviceSnapshot: {
        title: services[5].title,
        categoryName: 'Cleaning',
        price: services[5].price,
        durationMinutes: services[5].durationMinutes,
        providerBusinessName: prov3.providerProfile.businessName,
      },
      scheduledDate: dayOffset(-2),
      timeSlot: '08:00 AM – 10:00 AM',
      address: cust2.address,
      contactPhone: cust2.phone,
      providerNote: 'Deep cleaned 2 bedrooms, kitchen, and both bathrooms.',
      pricing: buildPricing(services[5].price),
      status: 'Completed',
      completedAt: dayOffset(-2),
      hasReview: true,
      statusHistory: [
        { status: 'Pending', note: 'Booking submitted.', changedByRole: 'customer', changedAt: dayOffset(-4) },
        { status: 'Completed', note: 'Crew completed checklist.', changedByRole: 'provider', changedAt: dayOffset(-2) },
      ],
    },
    {
      bookingNumber: 'SRV-2026-100104',
      customer: cust2._id,
      provider: prov1._id,
      service: services[0]._id,
      serviceSnapshot: {
        title: services[0].title,
        categoryName: 'AC Repair',
        price: services[0].price,
        durationMinutes: services[0].durationMinutes,
        providerBusinessName: prov1.providerProfile.businessName,
      },
      scheduledDate: dayOffset(-3),
      timeSlot: '04:00 PM – 06:00 PM',
      address: cust2.address,
      contactPhone: cust2.phone,
      pricing: buildPricing(services[0].price),
      status: 'Completed',
      completedAt: dayOffset(-3),
      hasReview: true,
      statusHistory: [
        { status: 'Pending', note: 'Booking submitted.', changedByRole: 'customer', changedAt: dayOffset(-5) },
        { status: 'Completed', note: 'Service complete.', changedByRole: 'provider', changedAt: dayOffset(-3) },
      ],
    },
    {
      bookingNumber: 'SRV-2026-100105',
      customer: cust1._id,
      provider: prov3._id,
      service: services[6]._id,
      serviceSnapshot: {
        title: services[6].title,
        categoryName: 'Computer Repair',
        price: services[6].price,
        durationMinutes: services[6].durationMinutes,
        providerBusinessName: prov3.providerProfile.businessName,
      },
      scheduledDate: dayOffset(1),
      timeSlot: '10:00 AM – 12:00 PM',
      address: cust1.address,
      contactPhone: cust1.phone,
      customerNotes: 'Laptop fan runs loudly during video calls.',
      pricing: buildPricing(services[6].price),
      status: 'Accepted',
      statusHistory: [
        { status: 'Pending', note: 'Booking submitted.', changedByRole: 'customer', changedAt: dayOffset(0) },
        { status: 'Accepted', note: 'Will bring thermal paste and blower.', changedByRole: 'provider', changedAt: dayOffset(0) },
      ],
    },
    {
      bookingNumber: 'SRV-2026-100106',
      customer: cust1._id,
      provider: prov1._id,
      service: services[1]._id,
      serviceSnapshot: {
        title: services[1].title,
        categoryName: 'Electrical',
        price: services[1].price,
        durationMinutes: services[1].durationMinutes,
        providerBusinessName: prov1.providerProfile.businessName,
      },
      scheduledDate: dayOffset(3),
      timeSlot: '12:00 PM – 02:00 PM',
      address: cust1.address,
      contactPhone: cust1.phone,
      customerNotes: 'Living room fan speed regulator stopped working.',
      pricing: buildPricing(services[1].price),
      status: 'Pending',
      statusHistory: [
        { status: 'Pending', note: 'Booking request submitted by customer.', changedByRole: 'customer', changedAt: dayOffset(0) },
      ],
    },
  ]);

  // 5. Seed 4 Verified Reviews
  await Review.create([
    {
      booking: b1._id,
      customer: cust1._id,
      provider: prov1._id,
      service: services[0]._id,
      rating: 5,
      comment: 'Super punctual and neat! Covered the wall with a wash jacket so zero water spilled. AC cools way faster now.',
    },
    {
      booking: b2._id,
      customer: cust1._id,
      provider: prov2._id,
      service: services[3]._id,
      rating: 5,
      comment: 'Fixed two leaking taps in under 30 minutes and charged exactly what was listed. Very polite technician.',
    },
    {
      booking: b3._id,
      customer: cust2._id,
      provider: prov3._id,
      service: services[5]._id,
      rating: 4.5 > 5 ? 5 : 4,
      comment: 'Apartment looks spotless, especially the kitchen chimney and bathroom tiles. Worth every rupee!',
    },
    {
      booking: b4._id,
      customer: cust2._id,
      provider: prov1._id,
      service: services[0]._id,
      rating: 5,
      comment: 'Transparent pricing and thorough inspection. Highly recommend CoolFlow & Spark Works.',
    },
  ]);

  // Recompute exact rating averages from seeded reviews
  for (const [svcId, provId] of [
    [services[0]._id, prov1._id],
    [services[3]._id, prov2._id],
    [services[5]._id, prov3._id],
  ]) {
    const sAgg = await Review.aggregate([
      { $match: { service: svcId } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await Service.findByIdAndUpdate(svcId, {
      ratingAvg: Math.round(sAgg[0].avg * 10) / 10,
      ratingCount: sAgg[0].count,
    });
    const pAgg = await Review.aggregate([
      { $match: { provider: provId } },
      { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]);
    await User.findByIdAndUpdate(provId, {
      'providerProfile.ratingAvg': Math.round(pAgg[0].avg * 10) / 10,
      'providerProfile.ratingCount': pAgg[0].count,
    });
  }

  console.log('[Seed] ServeEase database seeded successfully!');
  console.log('  Admin:    admin@serveease.com / Password123!');
  console.log('  Customer: ananya@example.com / Password123!');
  console.log('  Provider: rajesh.pro@serveease.com / Password123!');
  console.log('  Pending:  karan.pending@serveease.com / Password123!');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('[Seed] Error:', err);
  process.exit(1);
});
