# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: anyone who does strength training and wants to log it. Sign-up is open to everyone, with no
gym membership or invitation (owner's decision, 29 Dec 2026). On the website they can also book paid
sessions with the gym's trainers.

Secondary: the gym's admins, who manage accounts and roles, view members' workouts, follow bookings
and payments, and refund paid sessions.

## Product Purpose

RepForge is a gym tracker. Members log exercises, sets, reps and weight, see their personal records,
and book and pay for personal training (PT) sessions.

## Positioning

Workout tracking and PT booking in one place: the log, the records, and booking and paying for a
trainer at the same gym.

## Operating Context

- Website (Next.js) at the repo root, used on phones and computers. A separate Expo app in `mobile/`
  shares the same accounts and data; PT booking is on the website only.
- Session times are Kuwait time. Prices are in KWD with three decimals.
- Payment happens on MyFatoorah's page. Booking statuses update live on the customer's and admin's screens.

## Capabilities and Constraints

- Members: log workouts, see all sets and records, add progress photos and videos, get AI workout
  summaries and suggestions, export and import data, book, pay for and cancel PT sessions.
- Admins only: Bookings tab (refunds, payment history) and Users tab.
- Weights are stored in kg. The member's chosen unit is shown first.
- "Refunded" means MyFatoorah accepted the refund; the money can take days to arrive.
- Exercise data is never deleted as part of design or development work.

## Brand Commitments

- Name RepForge, tagline "Forge every rep.", and the dumbbell logo.
- The dark black-and-white look. Colours, sizes and fonts live in `design/tokens.json`, shared by the
  website and the mobile app (`npm run tokens` updates the website).
- Every weight is shown in both kg and lb.
- Open: the owner chose these three and also "Nothing is fixed". Treat these three as kept and
  everything else as open to change; ask before changing one of the three.

## Evidence on Hand

- The 6 trainers and 4 services with their prices are made-up samples, not real offers.
- No testimonials, member numbers or press exist. Do not invent any.

## Product Principles

1. Tracking and booking belong together; neither should feel like an add-on.
2. Always show the true state of a payment, including when it failed or is still unknown.
3. Show the price before the member commits, and the same price everywhere.
4. Protect members' training history.
