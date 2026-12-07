# StockFlow

A full-stack e-commerce storefront and inventory management application built with the MERN stack.

## Features

- **Customer Storefront**: Product catalog with filtering, search, product details, wishlist, shopping cart, checkout (COD & Razorpay test mode), order tracking, and PDF invoices.
- **Admin & Inventory Dashboard**: Product management, multi-warehouse stock tracking, supplier purchase orders, order fulfillment, and sales analytics.
- **POS Billing**: In-store point-of-sale billing with invoice generation and role-based access control.

## Tech Stack

- **Frontend**: React, Vite, Tailwind CSS, Redux Toolkit, TanStack Query, React Router, Recharts
- **Backend**: Node.js, Express, MongoDB, Mongoose, JWT Authentication, Zod

## Getting Started

### Prerequisites
- Node.js 18+
- MongoDB (or uses embedded MongoDB in development)

### Setup & Run

```bash
# Install dependencies
cd server && npm install
cd ../client && npm install

# Start backend server
cd server && npm start

# Start frontend dev server
cd client && npm run dev
```

Configure environment variables using `server/.env.example` and `client/.env.example`.
