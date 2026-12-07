const mongoose = require('mongoose');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const Category = require('../models/Category');
const Brand = require('../models/Brand');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const Inventory = require('../models/Inventory');
const Supplier = require('../models/Supplier');
const Customer = require('../models/Customer');
const Purchase = require('../models/Purchase');
const Sale = require('../models/Sale');
const Order = require('../models/Order');
const Cart = require('../models/Cart');
const Wishlist = require('../models/Wishlist');
const Address = require('../models/Address');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const StockMovement = require('../models/StockMovement');
const StockReservation = require('../models/StockReservation');
const StockTransfer = require('../models/StockTransfer');
const PurchaseReturn = require('../models/PurchaseReturn');
const SalesReturn = require('../models/SalesReturn');
const Coupon = require('../models/Coupon');
const CouponRedemption = require('../models/CouponRedemption');
const Review = require('../models/Review');
const Banner = require('../models/Banner');
const ReturnRequest = require('../models/ReturnRequest');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const Settings = require('../models/Settings');
const { toPaise, calculateLineTax } = require('./currency');
const {
  ROLES,
  MOVEMENT_TYPES,
  PURCHASE_STATUS,
  SALE_STATUS,
  PAYMENT_STATUS,
  ORDER_STATUS,
  ORDER_PAYMENT_STATUS,
} = require('../constants');

// 10 Categories matching the customer website category bar
const CATEGORIES_DATA = [
  {
    name: 'Mobiles',
    slug: 'mobiles',
    code: 'CAT-MOB',
    description: '5G Flagship Smartphones, Foldable Phones & AI Camera Devices',
    icon: 'Smartphone',
    color: '#2563EB',
    displayOrder: 1,
    imageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Laptops',
    slug: 'laptops',
    code: 'CAT-LAP',
    description: 'Ultrabooks, Creator Laptops, MacBook Pro & Business Workstations',
    icon: 'Laptop',
    color: '#4F46E5',
    displayOrder: 2,
    imageUrl: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Computers',
    slug: 'computers',
    code: 'CAT-COM',
    description: '4K Monitors, All-in-One Desktops, Mini PCs & Pro Displays',
    icon: 'Monitor',
    color: '#0284C7',
    displayOrder: 3,
    imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Tablets',
    slug: 'tablets',
    code: 'CAT-TAB',
    description: 'iPad Pro, Galaxy Tab AMOLED & Stylus Productivity Tablets',
    icon: 'Tablet',
    color: '#7C3AED',
    displayOrder: 4,
    imageUrl: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Headphones',
    slug: 'headphones',
    code: 'CAT-AUD',
    description: 'Active Noise Cancelling Headphones, True Wireless Earbuds & Studio Audio',
    icon: 'Headphones',
    color: '#E11D48',
    displayOrder: 5,
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Smartwatches',
    slug: 'smartwatches',
    code: 'CAT-WAT',
    description: 'AMOLED GPS Smartwatches, Fitness Trackers & Titanium Wearables',
    icon: 'Watch',
    color: '#059669',
    displayOrder: 6,
    imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Cameras',
    slug: 'cameras',
    code: 'CAT-CAM',
    description: 'Full-Frame Mirrorless Cameras, 4K Action Cams & Creator Vlogging Kits',
    icon: 'Camera',
    color: '#D97706',
    displayOrder: 7,
    imageUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Gaming',
    slug: 'gaming',
    code: 'CAT-GAM',
    description: 'Next-Gen Consoles, RGB Mechanical Keyboards, Gaming Mice & Controllers',
    icon: 'Gamepad2',
    color: '#9333EA',
    displayOrder: 8,
    imageUrl: 'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    code: 'CAT-ACC',
    description: 'NVMe SSDs, GaN Fast Chargers, Thunderbolt Docks & Power Banks',
    icon: 'Cpu',
    color: '#0D9488',
    displayOrder: 9,
    imageUrl: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=600&q=80',
  },
  {
    name: 'Networking & POS',
    slug: 'networking',
    code: 'CAT-NET',
    description: 'Wi-Fi 6E Mesh Routers, Managed Switches, Barcode Scanners & Thermal Printers',
    icon: 'Wifi',
    color: '#475569',
    displayOrder: 10,
    imageUrl: 'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=600&q=80',
  },
];

// 12 Leading Electronics Brands
const BRANDS_DATA = [
  { name: 'Apple', tagline: 'Think Different', isFeatured: true },
  { name: 'Samsung', tagline: 'Inspire the World, Create the Future', isFeatured: true },
  { name: 'Sony', tagline: 'Be Moved — Precision Audio & Imaging', isFeatured: true },
  { name: 'Dell', tagline: 'Innovating for Enterprise & Creators', isFeatured: true },
  { name: 'Lenovo', tagline: 'Smarter Technology for All', isFeatured: true },
  { name: 'HP', tagline: 'Keep Reinventing', isFeatured: true },
  { name: 'ASUS', tagline: 'In Search of Incredible & ROG Gaming', isFeatured: true },
  { name: 'Logitech', tagline: 'Defy Logic — Pro Peripherals', isFeatured: true },
  { name: 'OnePlus', tagline: 'Never Settle', isFeatured: true },
  { name: 'Canon', tagline: 'Delighting You Always', isFeatured: true },
  { name: 'Bose', tagline: 'Sound is Power', isFeatured: true },
  { name: 'LG', tagline: 'Life’s Good — UltraFine Displays', isFeatured: true },
];

// Curated high-resolution product images by category
const CATEGORY_IMAGE_GALLERIES = {
  0: [
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1592899677977-9c10ca588bbd?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=900&q=80',
  ],
  1: [
    'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2?auto=format&fit=crop&w=900&q=80',
  ],
  2: [
    'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1547082299-de196ea013d6?auto=format&fit=crop&w=900&q=80',
  ],
  3: [
    'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1561154464-82e9adf32764?auto=format&fit=crop&w=900&q=80',
  ],
  4: [
    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80',
  ],
  5: [
    'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1579586337278-3befd40fd17a?auto=format&fit=crop&w=900&q=80',
  ],
  6: [
    'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1502920917128-1aa500764cbd?auto=format&fit=crop&w=900&q=80',
  ],
  7: [
    'https://images.unsplash.com/photo-1606144042614-b2417e99c4e3?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=900&q=80',
  ],
  8: [
    'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=900&q=80',
  ],
  9: [
    'https://images.unsplash.com/photo-1544197150-b99a580bb7a8?auto=format&fit=crop&w=900&q=80',
    'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=900&q=80',
  ],
};

// 60 Realistic Electronics Products across all 10 categories
const PRODUCTS_CATALOG = [
  // 0: Mobiles (7)
  { catIdx: 0, name: 'iPhone 16 Pro Max (256GB, Natural Titanium)', brand: 'Apple', purchasePrice: 112000, sellingPrice: 134900, mrp: 144900, taxRate: 18, specs: [{ key: 'Processor', value: 'A18 Pro Bionic Chip' }, { key: 'Display', value: '6.9-inch Super Retina XDR 120Hz' }, { key: 'Storage', value: '256GB NVMe' }, { key: 'Camera', value: '48MP ProRAW Triple Camera System' }], featured: true, trending: true, deal: false },
  { catIdx: 0, name: 'Samsung Galaxy S24 Ultra 5G (12GB/512GB, Titanium Gray)', brand: 'Samsung', purchasePrice: 98000, sellingPrice: 121999, mrp: 139999, taxRate: 18, specs: [{ key: 'Processor', value: 'Snapdragon 8 Gen 3' }, { key: 'Display', value: '6.8-inch Dynamic AMOLED 2X QHD+' }, { key: 'RAM / Storage', value: '12GB / 512GB' }, { key: 'Camera', value: '200MP Quad Telephoto + S-Pen' }], featured: true, trending: true, deal: true },
  { catIdx: 0, name: 'OnePlus 12 5G (16GB/512GB, Flowy Emerald)', brand: 'OnePlus', purchasePrice: 52000, sellingPrice: 64999, mrp: 69999, taxRate: 18, specs: [{ key: 'Processor', value: 'Snapdragon 8 Gen 3' }, { key: 'Battery', value: '5400mAh with 100W SUPERVOOC' }, { key: 'Camera', value: '50MP Hasselblad Triple Camera' }], featured: false, trending: true, deal: true },
  { catIdx: 0, name: 'iPhone 15 (128GB, Blue)', brand: 'Apple', purchasePrice: 54000, sellingPrice: 65900, mrp: 79900, taxRate: 18, specs: [{ key: 'Processor', value: 'A16 Bionic' }, { key: 'Display', value: '6.1-inch Dynamic Island OLED' }, { key: 'Camera', value: '48MP Main Camera + USB-C' }], featured: true, trending: false, deal: true },
  { catIdx: 0, name: 'Samsung Galaxy Z Fold6 5G (12GB/256GB, Silver Shadow)', brand: 'Samsung', purchasePrice: 124000, sellingPrice: 149999, mrp: 164999, taxRate: 18, specs: [{ key: 'Form Factor', value: '7.6-inch Foldable Dynamic AMOLED 2X' }, { key: 'Processor', value: 'Snapdragon 8 Gen 3 for Galaxy' }], featured: true, trending: false, deal: false },
  { catIdx: 0, name: 'OnePlus Nord 4 5G (8GB/256GB, Mercurial Silver)', brand: 'OnePlus', purchasePrice: 23500, sellingPrice: 29999, mrp: 32999, taxRate: 18, specs: [{ key: 'Body', value: 'All-Metal Unibody 5G' }, { key: 'Processor', value: 'Snapdragon 7+ Gen 3' }], featured: false, trending: true, deal: true },
  { catIdx: 0, name: 'Samsung Galaxy A55 5G (8GB/256GB, Awesome Iceblue)', brand: 'Samsung', purchasePrice: 29500, sellingPrice: 36999, mrp: 42999, taxRate: 18, specs: [{ key: 'Display', value: '6.6-inch FHD+ Super AMOLED 120Hz' }, { key: 'Protection', value: 'IP67 Water & Dust Resistant' }], featured: false, trending: false, deal: true },

  // 1: Laptops (8)
  { catIdx: 1, name: 'MacBook Pro 14 M3 Pro (18GB Unified RAM / 512GB SSD)', brand: 'Apple', purchasePrice: 158000, sellingPrice: 184900, mrp: 199900, taxRate: 18, specs: [{ key: 'Processor', value: 'Apple M3 Pro (11-core CPU, 14-core GPU)' }, { key: 'Memory', value: '18GB Unified Memory' }, { key: 'Display', value: '14.2-inch Liquid Retina XDR ProMotion' }, { key: 'Battery', value: 'Up to 18 Hours' }], featured: true, trending: true, deal: false },
  { catIdx: 1, name: 'Lenovo ThinkPad X1 Carbon Gen 11 (Core i7 / 16GB / 512GB)', brand: 'Lenovo', purchasePrice: 108000, sellingPrice: 132500, mrp: 154000, taxRate: 18, specs: [{ key: 'Processor', value: '13th Gen Intel Core i7-1365U vPro' }, { key: 'RAM / Storage', value: '16GB LPDDR5 / 512GB Gen4 NVMe' }, { key: 'Weight', value: '1.12 kg Carbon-Fiber Chassis' }], featured: true, trending: true, deal: true },
  { catIdx: 1, name: 'Dell XPS 15 9530 Creator Edition (i7 / 32GB / 1TB / RTX 4060)', brand: 'Dell', purchasePrice: 152000, sellingPrice: 182900, mrp: 209900, taxRate: 18, specs: [{ key: 'Processor', value: 'Intel Core i7-13700H 14-Core' }, { key: 'Graphics', value: 'NVIDIA GeForce RTX 4060 8GB GDDR6' }, { key: 'Display', value: '15.6-inch 3.5K OLED Touch' }], featured: true, trending: false, deal: true },
  { catIdx: 1, name: 'ASUS ROG Zephyrus G16 Gaming Laptop (Core Ultra 9 / RTX 4070)', brand: 'ASUS', purchasePrice: 146000, sellingPrice: 174990, mrp: 199990, taxRate: 18, specs: [{ key: 'Processor', value: 'Intel Core Ultra 9 185H' }, { key: 'Display', value: '16-inch ROG Nebula OLED 240Hz' }, { key: 'Graphics', value: 'NVIDIA RTX 4070 8GB' }], featured: true, trending: true, deal: false },
  { catIdx: 1, name: 'HP EliteBook 840 G10 Enterprise (Core i7 / 32GB / 1TB SSD)', brand: 'HP', purchasePrice: 94000, sellingPrice: 114900, mrp: 132000, taxRate: 18, specs: [{ key: 'Processor', value: 'Intel Core i7-1355U' }, { key: 'Security', value: 'HP Wolf Pro Security + Fingerprint' }], featured: false, trending: false, deal: true },
  { catIdx: 1, name: 'MacBook Air 15 M3 Chip (16GB RAM / 512GB SSD, Midnight)', brand: 'Apple', purchasePrice: 118000, sellingPrice: 139900, mrp: 154900, taxRate: 18, specs: [{ key: 'Processor', value: 'Apple M3 8-Core CPU / 10-Core GPU' }, { key: 'Display', value: '15.3-inch Liquid Retina 500 nits' }], featured: true, trending: true, deal: false },
  { catIdx: 1, name: 'Dell Latitude 5440 Business Laptop (Core i5 / 16GB / 512GB)', brand: 'Dell', purchasePrice: 64000, sellingPrice: 78900, mrp: 92000, taxRate: 18, specs: [{ key: 'Processor', value: '13th Gen Intel Core i5-1345U' }, { key: 'Ports', value: '2x Thunderbolt 4, HDMI 2.0, RJ-45' }], featured: false, trending: false, deal: true },
  { catIdx: 1, name: 'Lenovo Legion Pro 5i Gaming (i7-14700HX / 16GB / RTX 4060)', brand: 'Lenovo', purchasePrice: 112000, sellingPrice: 136990, mrp: 158990, taxRate: 18, specs: [{ key: 'Processor', value: '14th Gen Intel Core i7-14700HX' }, { key: 'Display', value: '16-inch WQXGA 240Hz PureSight' }], featured: false, trending: true, deal: true },

  // 2: Computers & Monitors (6)
  { catIdx: 2, name: 'Dell UltraSharp 27 4K USB-C Hub Monitor (U2723QE)', brand: 'Dell', purchasePrice: 39500, sellingPrice: 49900, mrp: 61500, taxRate: 18, specs: [{ key: 'Panel', value: '27-inch 4K UHD IPS Black Technology' }, { key: 'Connectivity', value: '90W USB-C Power Delivery + RJ45 Hub' }], featured: true, trending: true, deal: true },
  { catIdx: 2, name: 'LG UltraFine 27UP850N 27-inch 4K UHD IPS Monitor', brand: 'LG', purchasePrice: 25200, sellingPrice: 31990, mrp: 41000, taxRate: 18, specs: [{ key: 'Resolution', value: '3840 x 2160 4K UHD VESA DisplayHDR 400' }, { key: 'Color Gamut', value: 'DCI-P3 95% Hardware Calibration' }], featured: false, trending: true, deal: true },
  { catIdx: 2, name: 'Apple iMac 24-inch M3 All-in-One Desktop (16GB / 512GB, Silver)', brand: 'Apple', purchasePrice: 128000, sellingPrice: 154900, mrp: 169900, taxRate: 18, specs: [{ key: 'Display', value: '24-inch 4.5K Retina Display' }, { key: 'Chip', value: 'Apple M3 8-Core CPU / 10-Core GPU' }], featured: true, trending: false, deal: false },
  { catIdx: 2, name: 'Samsung Odyssey G7 32-inch 4K 144Hz Smart Gaming Monitor', brand: 'Samsung', purchasePrice: 36000, sellingPrice: 44999, mrp: 56000, taxRate: 18, specs: [{ key: 'Refresh Rate', value: '144Hz 1ms GTG with G-Sync' }, { key: 'Resolution', value: '3840 x 2160 UHD IPS' }], featured: false, trending: true, deal: true },
  { catIdx: 2, name: 'Apple Mac Studio M2 Max Workstation (32GB / 512GB SSD)', brand: 'Apple', purchasePrice: 168000, sellingPrice: 198900, mrp: 209900, taxRate: 18, specs: [{ key: 'Processor', value: 'Apple M2 Max 12-Core CPU / 30-Core GPU' }, { key: 'Ports', value: '4x Thunderbolt 4, 10Gb Ethernet, SDXC' }], featured: true, trending: false, deal: false },
  { catIdx: 2, name: 'HP E24 G5 23.8-inch FHD Ergonomic Office Monitor', brand: 'HP', purchasePrice: 11800, sellingPrice: 15400, mrp: 18900, taxRate: 18, specs: [{ key: 'Panel', value: '23.8-inch IPS 75Hz Eye Ease' }], featured: false, trending: false, deal: true },

  // 3: Tablets (5)
  { catIdx: 3, name: 'iPad Pro 13-inch M4 Chip (256GB Wi-Fi, Space Black)', brand: 'Apple', purchasePrice: 104000, sellingPrice: 124900, mrp: 129900, taxRate: 18, specs: [{ key: 'Display', value: '13-inch Ultra Retina XDR Tandem OLED' }, { key: 'Chip', value: 'Apple M4 Chip with Neural Engine' }], featured: true, trending: true, deal: false },
  { catIdx: 3, name: 'Samsung Galaxy Tab S9 Ultra (12GB/256GB, S-Pen Included)', brand: 'Samsung', purchasePrice: 78000, sellingPrice: 94999, mrp: 108999, taxRate: 18, specs: [{ key: 'Display', value: '14.6-inch Dynamic AMOLED 2X 120Hz' }, { key: 'Durability', value: 'IP68 Armor Aluminum + S-Pen' }], featured: true, trending: false, deal: true },
  { catIdx: 3, name: 'iPad Air 11-inch M2 Chip (128GB Wi-Fi, Starlight)', brand: 'Apple', purchasePrice: 48500, sellingPrice: 57900, mrp: 59900, taxRate: 18, specs: [{ key: 'Chip', value: 'Apple M2 8-Core CPU' }, { key: 'Compatibility', value: 'Apple Pencil Pro & Magic Keyboard' }], featured: false, trending: true, deal: false },
  { catIdx: 3, name: 'OnePlus Pad 2 (12GB/256GB, Nimbus Gray, Snapdragon 8 Gen 3)', brand: 'OnePlus', purchasePrice: 32500, sellingPrice: 39999, mrp: 44999, taxRate: 18, specs: [{ key: 'Display', value: '12.1-inch 3K 144Hz ReadFit Display' }, { key: 'Battery', value: '9510mAh with 67W Fast Charge' }], featured: false, trending: true, deal: true },
  { catIdx: 3, name: 'Lenovo Tab P12 Pro AMOLED (8GB/256GB with Precision Pen 3)', brand: 'Lenovo', purchasePrice: 41000, sellingPrice: 51990, mrp: 62000, taxRate: 18, specs: [{ key: 'Display', value: '12.6-inch 2K AMOLED Dolby Vision' }], featured: false, trending: false, deal: true },

  // 4: Headphones & Audio (6)
  { catIdx: 4, name: 'Sony WH-1000XM5 Wireless Active Noise Cancelling Headphones', brand: 'Sony', purchasePrice: 21500, sellingPrice: 27990, mrp: 34990, taxRate: 18, specs: [{ key: 'ANC', value: '8-Microphone Auto NC Optimizer + V1 Processor' }, { key: 'Battery', value: '30 Hours Playback with USB-PD Quick Charge' }], featured: true, trending: true, deal: true },
  { catIdx: 4, name: 'Apple AirPods Pro (2nd Gen) with MagSafe USB-C Case', brand: 'Apple', purchasePrice: 17900, sellingPrice: 22490, mrp: 24900, taxRate: 18, specs: [{ key: 'Chip', value: 'Apple H2 Headphone Chip' }, { key: 'Audio', value: '2x Active Noise Cancellation + Adaptive Audio' }], featured: true, trending: true, deal: false },
  { catIdx: 4, name: 'Bose QuietComfort Ultra Wireless Noise Cancelling Headphones', brand: 'Bose', purchasePrice: 27500, sellingPrice: 34900, mrp: 39900, taxRate: 18, specs: [{ key: 'Audio', value: 'Bose Immersive Spatial Audio + CustomTune' }, { key: 'Battery', value: 'Up to 24 Hours' }], featured: true, trending: false, deal: true },
  { catIdx: 4, name: 'Sony WF-1000XM5 Truly Wireless ANC Earbuds (Black)', brand: 'Sony', purchasePrice: 16800, sellingPrice: 21990, mrp: 27990, taxRate: 18, specs: [{ key: 'Driver', value: 'Dynamic Driver X with LDAC Hi-Res Audio' }], featured: false, trending: true, deal: true },
  { catIdx: 4, name: 'Samsung Galaxy Buds3 Pro AI True Wireless Earbuds', brand: 'Samsung', purchasePrice: 14500, sellingPrice: 18999, mrp: 22999, taxRate: 18, specs: [{ key: 'Audio', value: 'Dual-Amp 2-Way Speaker + Galaxy AI Interpreter' }], featured: false, trending: true, deal: true },
  { catIdx: 4, name: 'Bose SoundLink Flex Bluetooth Portable Waterproof Speaker', brand: 'Bose', purchasePrice: 10800, sellingPrice: 13900, mrp: 16900, taxRate: 18, specs: [{ key: 'Protection', value: 'IP67 Waterproof & PositionIQ Technology' }], featured: false, trending: false, deal: true },

  // 5: Smartwatches (5)
  { catIdx: 5, name: 'Apple Watch Ultra 2 GPS + Cellular (49mm Titanium Case)', brand: 'Apple', purchasePrice: 69500, sellingPrice: 84900, mrp: 89900, taxRate: 18, specs: [{ key: 'Case', value: '49mm Aerospace-Grade Titanium' }, { key: 'Display', value: '3000-nit Always-On Retina Display' }, { key: 'Water Resistance', value: '100m Dive Certified + Dual-Frequency GPS' }], featured: true, trending: true, deal: false },
  { catIdx: 5, name: 'Samsung Galaxy Watch Ultra (47mm LTE, Titanium Gray)', brand: 'Samsung', purchasePrice: 44000, sellingPrice: 55999, mrp: 69999, taxRate: 18, specs: [{ key: 'Build', value: ' Cushion Titanium Grade 4 + 10ATM' }, { key: 'Battery', value: 'Up to 100 Hours in Power Saving Mode' }], featured: true, trending: true, deal: true },
  { catIdx: 5, name: 'Apple Watch Series 10 GPS (46mm Jet Black Aluminum)', brand: 'Apple', purchasePrice: 36500, sellingPrice: 44900, mrp: 49900, taxRate: 18, specs: [{ key: 'Display', value: 'Wide-Angle OLED + Sleep Apnea Notifications' }], featured: false, trending: true, deal: false },
  { catIdx: 5, name: 'OnePlus Watch 2 WearOS Smartwatch (Radiant Steel)', brand: 'OnePlus', purchasePrice: 17200, sellingPrice: 21999, mrp: 27999, taxRate: 18, specs: [{ key: 'Architecture', value: 'Dual-Engine Snapdragon W5 + BES2700' }, { key: 'Battery', value: '100 Hours Smart Mode' }], featured: false, trending: false, deal: true },
  { catIdx: 5, name: 'Samsung Galaxy Watch7 (44mm Bluetooth, Green)', brand: 'Samsung', purchasePrice: 21500, sellingPrice: 27999, mrp: 32999, taxRate: 18, specs: [{ key: 'Processor', value: '3nm Exynos W1000 + BioActive Sensor' }], featured: false, trending: false, deal: true },

  // 6: Cameras (5)
  { catIdx: 6, name: 'Sony Alpha ILCE-7M4 (A7 IV) Full-Frame Mirrorless Camera Body', brand: 'Sony', purchasePrice: 176000, sellingPrice: 214990, mrp: 242990, taxRate: 18, specs: [{ key: 'Sensor', value: '33MP Full-Frame Exmor R CMOS' }, { key: 'Video', value: '4K 60p 10-bit 4:2:2 Internal Recording' }], featured: true, trending: true, deal: true },
  { catIdx: 6, name: 'Canon EOS R6 Mark II Full-Frame Mirrorless Camera (24-105mm Kit)', brand: 'Canon', purchasePrice: 192000, sellingPrice: 234990, mrp: 264995, taxRate: 18, specs: [{ key: 'Sensor', value: '24.2MP Full-Frame CMOS + 40fps Electronic Shutter' }, { key: 'AF', value: 'Dual Pixel CMOS AF II' }], featured: true, trending: false, deal: true },
  { catIdx: 6, name: 'Sony ZV-E10L APS-C Interchangeable-Lens Vlogging Camera', brand: 'Sony', purchasePrice: 48500, sellingPrice: 59990, mrp: 69990, taxRate: 18, specs: [{ key: 'Lens', value: '16-50mm Power Zoom Lens Included' }, { key: 'Audio', value: 'Directional 3-Capsule Mic with Wind Screen' }], featured: false, trending: true, deal: true },
  { catIdx: 6, name: 'Canon EOS R50 Content Creator Mirrorless Camera (RF-S 18-45mm)', brand: 'Canon', purchasePrice: 54000, sellingPrice: 66990, mrp: 75995, taxRate: 18, specs: [{ key: 'Video', value: '6K Oversampled Uncropped 4K 30p' }], featured: false, trending: false, deal: true },
  { catIdx: 6, name: 'Sony FE 24-70mm f/2.8 GM II G-Master Standard Zoom Lens', brand: 'Sony', purchasePrice: 148000, sellingPrice: 179990, mrp: 199990, taxRate: 18, specs: [{ key: 'Aperture', value: 'Constant f/2.8 G-Master Optics' }], featured: false, trending: false, deal: false },

  // 7: Gaming (6)
  { catIdx: 7, name: 'Sony PlayStation 5 Slim Disc Edition 1TB Console (PS5)', brand: 'Sony', purchasePrice: 43500, sellingPrice: 52990, mrp: 54990, taxRate: 18, specs: [{ key: 'Storage', value: '1TB Custom Ultra-High-Speed NVMe SSD' }, { key: 'Output', value: '4K 120Hz + Ray Tracing + DualSense Haptics' }], featured: true, trending: true, deal: false },
  { catIdx: 7, name: 'ASUS ROG Ally RC71L Handheld Gaming Console (Ryzen Z1 Extreme)', brand: 'ASUS', purchasePrice: 41000, sellingPrice: 51990, mrp: 69990, taxRate: 18, specs: [{ key: 'Processor', value: 'AMD Ryzen Z1 Extreme RDNA 3' }, { key: 'Display', value: '7-inch FHD 120Hz FreeSync Premium Touch' }], featured: true, trending: true, deal: true },
  { catIdx: 7, name: 'Logitech G Pro X Superlight 2 Wireless Esports Gaming Mouse', brand: 'Logitech', purchasePrice: 10200, sellingPrice: 13495, mrp: 16995, taxRate: 18, specs: [{ key: 'Sensor', value: 'HERO 2 32,000 DPI + LIGHTFORCE Hybrid Switches' }, { key: 'Weight', value: '60g Ultra-Lightweight' }], featured: false, trending: true, deal: true },
  { catIdx: 7, name: 'ASUS ROG Azoth 75% Wireless Custom Gaming Mechanical Keyboard', brand: 'ASUS', purchasePrice: 16500, sellingPrice: 21499, mrp: 26999, taxRate: 18, specs: [{ key: 'Switches', value: 'Hot-Swappable Pre-Lubed ROG NX Mechanical' }, { key: 'Display', value: '2-inch OLED Status Panel' }], featured: false, trending: false, deal: true },
  { catIdx: 7, name: 'Sony DualSense Wireless Controller for PlayStation 5 (Cosmic Red)', brand: 'Sony', purchasePrice: 4800, sellingPrice: 6190, mrp: 6890, taxRate: 18, specs: [{ key: 'Features', value: 'Haptic Feedback + Dynamic Adaptive Triggers' }], featured: false, trending: true, deal: false },
  { catIdx: 7, name: 'Logitech G923 TRUEFORCE Racing Wheel and Pedals for PS5 & PC', brand: 'Logitech', purchasePrice: 26500, sellingPrice: 33995, mrp: 42995, taxRate: 18, specs: [{ key: 'Force Feedback', value: 'Next-Gen TRUEFORCE High-Definition Haptics' }], featured: false, trending: false, deal: true },

  // 8: Accessories & Storage (6)
  { catIdx: 8, name: 'Samsung 990 PRO 2TB PCIe 4.0 NVMe M.2 Internal SSD', brand: 'Samsung', purchasePrice: 12800, sellingPrice: 16499, mrp: 22999, taxRate: 18, specs: [{ key: 'Sequential Read', value: 'Up to 7,450 MB/s' }, { key: 'Interface', value: 'PCIe Gen 4.0 x4 NVMe 2.0' }], featured: true, trending: true, deal: true },
  { catIdx: 8, name: 'Logitech MX Master 3S Wireless Ergonomic Productivity Mouse', brand: 'Logitech', purchasePrice: 6800, sellingPrice: 8995, mrp: 10995, taxRate: 18, specs: [{ key: 'Sensor', value: '8000 DPI Track-on-Glass + MagSpeed Wheel' }], featured: true, trending: true, deal: true },
  { catIdx: 8, name: 'Logitech MX Keys S Wireless Illuminated Productivity Keyboard', brand: 'Logitech', purchasePrice: 7900, sellingPrice: 10495, mrp: 12995, taxRate: 18, specs: [{ key: 'Connectivity', value: 'Multi-Device Bluetooth & Logi Bolt USB' }], featured: false, trending: true, deal: true },
  { catIdx: 8, name: 'Dell WD22TB4 Thunderbolt 4 Modular Enterprise Docking Station', brand: 'Dell', purchasePrice: 18200, sellingPrice: 23490, mrp: 28900, taxRate: 18, specs: [{ key: 'Power Delivery', value: '130W ExpressCharge + Dual 4K Display Support' }], featured: false, trending: false, deal: true },
  { catIdx: 8, name: 'Samsung T9 2TB USB 3.2 Gen 2x2 Portable External SSD', brand: 'Samsung', purchasePrice: 14500, sellingPrice: 18999, mrp: 24999, taxRate: 18, specs: [{ key: 'Speed', value: 'Up to 2,000 MB/s Read/Write' }], featured: false, trending: false, deal: true },
  { catIdx: 8, name: 'Apple 140W USB-C GaN Power Adapter + MagSafe 3 Cable Kit', brand: 'Apple', purchasePrice: 6800, sellingPrice: 8900, mrp: 9900, taxRate: 18, specs: [{ key: 'Output', value: '140W USB-PD 3.1 Fast Charge' }], featured: false, trending: false, deal: false },

  // 9: Networking & POS (6)
  { catIdx: 9, name: 'ASUS ROG Rapture GT-AX11000 Pro Tri-Band WiFi 6 Gaming Router', brand: 'ASUS', purchasePrice: 26500, sellingPrice: 33990, mrp: 42990, taxRate: 18, specs: [{ key: 'Speed', value: 'AX11000 Tri-Band + 10G & 2.5G WAN/LAN Ports' }], featured: false, trending: true, deal: true },
  { catIdx: 9, name: 'Logitech Brio 4K Ultra HD Pro Business & Streaming Webcam', brand: 'Logitech', purchasePrice: 11800, sellingPrice: 15495, mrp: 19995, taxRate: 18, specs: [{ key: 'Resolution', value: '4K Ultra HD 30fps / 1080p 60fps + RightLight 3 HDR' }], featured: false, trending: false, deal: true },
  { catIdx: 9, name: 'HP LaserJet Pro MFP 4104dw Wireless Duplex Laser Printer', brand: 'HP', purchasePrice: 24500, sellingPrice: 31400, mrp: 36900, taxRate: 18, specs: [{ key: 'Print Speed', value: 'Up to 40 ppm Automatic Two-Sided Printing' }], featured: false, trending: false, deal: true },
  { catIdx: 9, name: 'Canon PIXMA G3730 MegaTank All-in-One Wireless Ink Tank Printer', brand: 'Canon', purchasePrice: 11200, sellingPrice: 14495, mrp: 17995, taxRate: 18, specs: [{ key: 'Page Yield', value: 'Up to 7,700 Color Pages per Refill Set' }], featured: false, trending: false, deal: true },
  { catIdx: 9, name: 'Lenovo ThinkVision M14t Gen 2 14-inch Portable USB-C Touch Monitor', brand: 'Lenovo', purchasePrice: 18500, sellingPrice: 23900, mrp: 28500, taxRate: 18, specs: [{ key: 'Panel', value: '14-inch 2.2K IPS 10-Point Touch with Active Stylus' }], featured: false, trending: false, deal: true },
  { catIdx: 9, name: 'Dell PowerEdge T150 Tower Entry Enterprise Server (Xeon E-2314)', brand: 'Dell', purchasePrice: 68000, sellingPrice: 84900, mrp: 98000, taxRate: 18, specs: [{ key: 'Processor', value: 'Intel Xeon E-2314 4-Core + 16GB ECC DDR4' }], featured: false, trending: false, deal: true },
];

const SUPPLIERS_DATA = [
  { name: 'Rajesh Mehta', companyName: 'Ingram Micro India Tech Distribution', phone: '+91 98201 44101', email: 'procurement@ingrammicro-demo.in', gstin: '27AAACI1201A1Z1', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Vikramaditya Nair', companyName: 'Redington Enterprise Supply Chain Ltd.', phone: '+91 98450 22310', email: 'orders@redington-demo.in', gstin: '33AAACR4412B1Z8', city: 'Chennai', state: 'Tamil Nadu', stateCode: '33' },
  { name: 'Sandeep Kulkarni', companyName: 'Savex Technologies Pvt. Ltd.', phone: '+91 98211 77812', email: 'sales@savex-demo.in', gstin: '27AAACS8810C1Z4', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Ananya Deshmukh', companyName: 'Rashi Peripherals (RP Tech India)', phone: '+91 98190 66541', email: 'b2b@rptech-demo.in', gstin: '27AAACR9901D1Z2', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Karan Malhotra', companyName: 'Supertron Electronics Pvt. Ltd.', phone: '+91 98300 51234', email: 'supply@supertron-demo.in', gstin: '19AAACS3112E1Z9', city: 'Kolkata', state: 'West Bengal', stateCode: '19' },
  { name: 'Prakash Joshi', companyName: 'Compuage Infocom Distribution', phone: '+91 98220 91230', email: 'billing@compuage-demo.in', gstin: '27AAACC6523F1Z5', city: 'Pune', state: 'Maharashtra', stateCode: '27' },
  { name: 'Deepak Sharma', companyName: 'Iris Global Services Pvt. Ltd.', phone: '+91 98111 45009', email: 'channel@irisglobal-demo.in', gstin: '07AAACI7721G1Z3', city: 'New Delhi', state: 'Delhi', stateCode: '07' },
  { name: 'Neha Agarwal', companyName: 'Priya Limited IT Infrastructure', phone: '+91 98204 81209', email: 'accounts@priyait-demo.in', gstin: '27AAACP4129H1Z7', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Harishankar Reddy', companyName: 'Fortune Marketing Enterprise Hardware', phone: '+91 98490 33412', email: 'sales@fortunemkt-demo.in', gstin: '36AAACF5190J1Z1', city: 'Hyderabad', state: 'Telangana', stateCode: '36' },
  { name: 'Gaurav Singhania', companyName: 'TechnoBind Solutions Pvt. Ltd.', phone: '+91 98801 77421', email: 'orders@technobind-demo.in', gstin: '29AAACT8821K1Z6', city: 'Bengaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Manish Patel', companyName: 'Apex Consumer Electronics India', phone: '+91 98250 11920', email: 'pos@apexbarcode-demo.in', gstin: '24AAACA2291L1Z4', city: 'Ahmedabad', state: 'Gujarat', stateCode: '24' },
  { name: 'Siddharth Verma', companyName: 'NetRack Server & Audio Enclosures', phone: '+91 98860 55410', email: 'dispatch@netrack-demo.in', gstin: '29AAACN7412M1Z2', city: 'Bengaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Ritu Chatterjee', companyName: 'Eastern Digital Storage Hub', phone: '+91 98310 66291', email: 'sales@easterndigital-demo.in', gstin: '19AAACE9102N1Z8', city: 'Kolkata', state: 'West Bengal', stateCode: '19' },
  { name: 'Arvind Subramanian', companyName: 'Southern Mobility & Flagship Distributors', phone: '+91 98401 99812', email: 'power@southernups-demo.in', gstin: '33AAACS1182P1Z5', city: 'Chennai', state: 'Tamil Nadu', stateCode: '33' },
  { name: 'Nitin Gadkari', companyName: 'Western Industrial Tech Corp', phone: '+91 98230 44719', email: 'cables@westerncabling-demo.in', gstin: '27AAACW3391Q1Z1', city: 'Nagpur', state: 'Maharashtra', stateCode: '27' },
];

const CUSTOMERS_DATA = [
  { name: 'Aarav Sharma', companyName: 'Nexus FinTech Solutions Pvt. Ltd.', phone: '+91 98201 10001', email: 'customer@stockflow.in', gstin: '27AAACN1001A1Z5', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Priya Nair', companyName: 'CloudNine Retail Chain Ltd.', phone: '+91 98201 10002', email: 'it@cloudnineretail.in', gstin: '27AAACC1002B1Z4', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Rohan Deshmukh', companyName: 'Sahyadri Supermarkets Pvt. Ltd.', phone: '+91 98220 10003', email: 'pos@sahyadrimart.in', gstin: '27AAACS1003C1Z3', city: 'Pune', state: 'Maharashtra', stateCode: '27' },
  { name: 'Sneha Iyer', companyName: 'Deccan Logistics & Freight Corp', phone: '+91 98801 10004', email: 'admin@deccanlogistics.in', gstin: '29AAACD1004D1Z2', city: 'Bengaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Vikram Singh', companyName: 'Apex Healthcare Diagnostics', phone: '+91 98110 10005', email: 'purchase@apexdiagnostics.in', gstin: '07AAACA1005E1Z1', city: 'New Delhi', state: 'Delhi', stateCode: '07' },
  { name: 'Kavita Menon', companyName: 'Malabar Spices & Exports Ltd.', phone: '+91 98450 10006', email: 'ops@malabarexports.in', gstin: '29AAACM1006F1Z9', city: 'Bengaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Aditya Kulkarni', companyName: 'Pune Engineering Works', phone: '+91 98230 10007', email: 'stores@puneeng.in', gstin: '27AAACP1007G1Z8', city: 'Pune', state: 'Maharashtra', stateCode: '27' },
  { name: 'Meera Krishnan', companyName: 'Coromandel Textiles & Apparel', phone: '+91 98400 10008', email: 'it@coromandeltextiles.in', gstin: '33AAACC1008H1Z7', city: 'Chennai', state: 'Tamil Nadu', stateCode: '33' },
  { name: 'Rahul Bansal', companyName: 'Bansal Wholesale Mart', phone: '+91 98250 10009', email: 'billing@bansalmart.in', gstin: '24AAACB1009J1Z6', city: 'Ahmedabad', state: 'Gujarat', stateCode: '24' },
  { name: 'Pooja Joshi', companyName: 'Verve Digital Media Agency', phone: '+91 98202 10010', email: 'finance@vervemedia.in', gstin: '27AAACV1010K1Z5', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Suresh Babu', companyName: 'Hyderabad Pharma Distributors', phone: '+91 98490 10011', email: 'it@hydpharma.in', gstin: '36AAACH1011L1Z4', city: 'Hyderabad', state: 'Telangana', stateCode: '36' },
  { name: 'Divya Kapoor', companyName: 'Northern Educational Trust', phone: '+91 98101 10012', email: 'campus@northernedu.in', gstin: '07AAACN1012M1Z3', city: 'New Delhi', state: 'Delhi', stateCode: '07' },
  { name: 'Amitabh Chatterjee', companyName: 'Hooghly Marine Services', phone: '+91 98301 10013', email: 'procurement@hooghlymarine.in', gstin: '19AAACH1013N1Z2', city: 'Kolkata', state: 'West Bengal', stateCode: '19' },
  { name: 'Nandini Rao', companyName: 'Silicon Valley Co-Working Spaces', phone: '+91 98861 10014', email: 'facilities@svcowork.in', gstin: '29AAACS1014P1Z1', city: 'Bengaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Kunal Shah', companyName: 'Zest Hypermarket India', phone: '+91 98203 10015', email: 'stores@zesthyper.in', gstin: '27AAACZ1015Q1Z9', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Anjali Deshpande', companyName: 'Konkan Agro Processing Ltd.', phone: '+91 98221 10016', email: 'office@konkanagro.in', gstin: '27AAACK1016R1Z8', city: 'Ratnagiri', state: 'Maharashtra', stateCode: '27' },
  { name: 'Rajat Gupta', companyName: 'Gurugram CyberTech Consultants', phone: '+91 98180 10017', email: 'it@cybertechggn.in', gstin: '06AAACG1017S1Z7', city: 'Gurugram', state: 'Haryana', stateCode: '06' },
  { name: 'Swati Patil', companyName: 'Nashik Vineyard Hospitality', phone: '+91 98231 10018', email: 'admin@nashikvineyard.in', gstin: '27AAACN1018T1Z6', city: 'Nashik', state: 'Maharashtra', stateCode: '27' },
  { name: 'Manoj Tiwari', companyName: 'Gomti Retail Superstore', phone: '+91 98390 10019', email: 'billing@gomtiretail.in', gstin: '09AAACG1019U1Z5', city: 'Lucknow', state: 'Uttar Pradesh', stateCode: '09' },
  { name: 'Shruti Hegde', companyName: 'Mangalore Port Logistics', phone: '+91 98451 10020', email: 'ops@mloreport.in', gstin: '29AAACM1020V1Z4', city: 'Mangaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Deepika Padukone', companyName: 'Horizon Design Studios', phone: '+91 98204 10021', email: 'studio@horizondesign.in', gstin: '27AAACH1021W1Z3', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Harshvardhan Rane', companyName: 'Rajputana Heritage Hotels', phone: '+91 98290 10022', email: 'it@rajputanahotels.in', gstin: '08AAACR1022X1Z2', city: 'Jaipur', state: 'Rajasthan', stateCode: '08' },
  { name: 'Tanvi Sawant', companyName: 'Thane Industrial Auto Parts', phone: '+91 98205 10023', email: 'accounts@thaneautoparts.in', gstin: '27AAACT1023Y1Z1', city: 'Thane', state: 'Maharashtra', stateCode: '27' },
  { name: 'Nikhil Kamath', companyName: 'Beacon Quantitative Trading', phone: '+91 98802 10024', email: 'infra@beaconquant.in', gstin: '29AAACB1024Z1Z9', city: 'Bengaluru', state: 'Karnataka', stateCode: '29' },
  { name: 'Bhavna Parekh', companyName: 'Surat Diamond Bourse IT Cell', phone: '+91 98251 10025', email: 'itcell@suratbourse.in', gstin: '24AAACS1025A1Z8', city: 'Surat', state: 'Gujarat', stateCode: '24' },
  { name: 'Varun Dhawan', companyName: 'Metro Multiplex Cinemas', phone: '+91 98206 10026', email: 'pos@metromultiplex.in', gstin: '27AAACM1026B1Z7', city: 'Mumbai', state: 'Maharashtra', stateCode: '27' },
  { name: 'Ishita Dutta', companyName: 'SaltLake Software Labs', phone: '+91 98302 10027', email: 'admin@saltlakelabs.in', gstin: '19AAACS1027C1Z6', city: 'Kolkata', state: 'West Bengal', stateCode: '19' },
  { name: 'Chetan Bhagat', companyName: 'Modern Bookstores & Cafe Chain', phone: '+91 98112 10028', email: 'orders@modernbooks.in', gstin: '07AAACM1028D1Z5', city: 'New Delhi', state: 'Delhi', stateCode: '07' },
  { name: 'Lavanya Tripathi', companyName: 'Vizag Coastal Cold Storage', phone: '+91 98491 10029', email: 'ops@vizagcold.in', gstin: '36AAACV1029E1Z4', city: 'Hyderabad', state: 'Telangana', stateCode: '36' },
  { name: 'Yashwant Sinha', companyName: 'Navi Mumbai Smart Warehousing', phone: '+91 98207 10030', email: 'ops@navismartwh.in', gstin: '27AAACN1030F1Z3', city: 'Navi Mumbai', state: 'Maharashtra', stateCode: '27' },
];

const seedDatabase = async () => {
  await Promise.all([
    User.deleteMany({}),
    RefreshToken.deleteMany({}),
    Category.deleteMany({}),
    Brand.deleteMany({}),
    Product.deleteMany({}),
    Warehouse.deleteMany({}),
    Inventory.deleteMany({}),
    Supplier.deleteMany({}),
    Customer.deleteMany({}),
    Purchase.deleteMany({}),
    Sale.deleteMany({}),
    Order.deleteMany({}),
    Cart.deleteMany({}),
    Wishlist.deleteMany({}),
    Address.deleteMany({}),
    Invoice.deleteMany({}),
    Payment.deleteMany({}),
    StockMovement.deleteMany({}),
    StockReservation.deleteMany({}),
    StockTransfer.deleteMany({}),
    PurchaseReturn.deleteMany({}),
    SalesReturn.deleteMany({}),
    Coupon.deleteMany({}),
    CouponRedemption.deleteMany({}),
    Review.deleteMany({}),
    Banner.deleteMany({}),
    ReturnRequest.deleteMany({}),
    Notification.deleteMany({}),
    ActivityLog.deleteMany({}),
    Settings.deleteMany({}),
  ]);

  // 1. Create 3 Warehouses
  const warehouses = await Warehouse.insertMany([
    {
      name: 'Mumbai Central Hub (Andheri MIDC)',
      code: 'WH-MUM-01',
      address: {
        line1: 'Plot 42, MIDC Industrial Area, Andheri East',
        city: 'Mumbai',
        state: 'Maharashtra',
        stateCode: '27',
        pincode: '400093',
      },
      managerName: 'Arjun Deshmukh',
      contactNumber: '+91 22 4890 7701',
      email: 'mumbai.hub@stockflow.in',
      capacityUnits: 15000,
      isDefault: true,
      status: 'active',
    },
    {
      name: 'Bengaluru South Fulfillment Center',
      code: 'WH-BLR-02',
      address: {
        line1: 'Phase 2, Electronic City Industrial Zone',
        city: 'Bengaluru',
        state: 'Karnataka',
        stateCode: '29',
        pincode: '560100',
      },
      managerName: 'Karthik Rajagopal',
      contactNumber: '+91 80 4120 8890',
      email: 'blr.fc@stockflow.in',
      capacityUnits: 10000,
      isDefault: false,
      status: 'active',
    },
    {
      name: 'Delhi NCR Northern Distribution Center',
      code: 'WH-DEL-03',
      address: {
        line1: 'Sector 63, Noida Industrial Corridor',
        city: 'New Delhi',
        state: 'Delhi',
        stateCode: '07',
        pincode: '110020',
      },
      managerName: 'Siddharth Malhotra',
      contactNumber: '+91 11 4090 3310',
      email: 'ncr.dc@stockflow.in',
      capacityUnits: 10000,
      isDefault: false,
      status: 'active',
    },
  ]);

  const [whMum, whBlr, whDel] = warehouses;

  // 2. Singleton Settings
  const settings = await Settings.create({
    singletonKey: 'GLOBAL_SETTINGS',
    companyName: 'StockFlow Smart Commerce & Distribution Pvt. Ltd.',
    tagline: 'Omni-Channel Electronics Storefront & Enterprise Inventory ERP',
    email: 'billing@stockflow.in',
    phone: '+91 22 4890 7700',
    website: 'https://stockflow.in',
    gstin: '27AABCS1429B1Z5',
    pan: 'AABCS1429B',
    address: {
      line1: 'Plot 42, MIDC Industrial Area, Andheri East',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '400093',
    },
    currency: 'INR',
    currencySymbol: '₹',
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD/MM/YYYY',
    invoicePrefix: 'INV-2026-',
    nextInvoiceSequence: 1201,
    defaultWarehouse: whMum._id,
  });

  // 3. Create Users (Admin, Manager, Staff, and Customer accounts)
  const defaultPasswordHash = await User.hashPassword('Demo@1234');
  const users = await User.insertMany([
    {
      name: 'Aarav Mehta (Admin)',
      email: 'admin@stockflow.in',
      passwordHash: defaultPasswordHash,
      phone: '+91 98200 11001',
      role: ROLES.ADMIN,
      department: 'Executive & Finance',
      assignedWarehouse: whMum._id,
      isActive: true,
      lastLoginAt: new Date(),
    },
    {
      name: 'Riya Kulkarni (Manager)',
      email: 'manager@stockflow.in',
      passwordHash: defaultPasswordHash,
      phone: '+91 98200 11002',
      role: ROLES.MANAGER,
      department: 'Supply Chain & Procurement',
      assignedWarehouse: whMum._id,
      isActive: true,
      lastLoginAt: new Date(Date.now() - 2 * 3600 * 1000),
    },
    {
      name: 'Kabir Verma (POS Staff)',
      email: 'staff@stockflow.in',
      passwordHash: defaultPasswordHash,
      phone: '+91 98200 11003',
      role: ROLES.STAFF,
      department: 'POS & Order Fulfillment',
      assignedWarehouse: whMum._id,
      isActive: true,
      lastLoginAt: new Date(Date.now() - 4 * 3600 * 1000),
    },
    {
      name: 'Aarav Sharma (Customer)',
      email: 'customer@stockflow.in',
      passwordHash: defaultPasswordHash,
      phone: '+91 98201 10001',
      role: ROLES.CUSTOMER,
      department: 'Customer',
      isActive: true,
      lastLoginAt: new Date(Date.now() - 1 * 3600 * 1000),
    },
    {
      name: 'Priya Nair',
      email: 'priya.customer@stockflow.in',
      passwordHash: defaultPasswordHash,
      phone: '+91 98201 10002',
      role: ROLES.CUSTOMER,
      department: 'Customer',
      isActive: true,
    },
    {
      name: 'Rohan Deshmukh',
      email: 'rohan.customer@stockflow.in',
      passwordHash: defaultPasswordHash,
      phone: '+91 98220 10003',
      role: ROLES.CUSTOMER,
      department: 'Customer',
      isActive: true,
    },
  ]);

  const [adminUser, managerUser, staffUser, demoCustomer, customer2, customer3] = users;
  const customerUsers = [demoCustomer, customer2, customer3];

  // Create saved delivery addresses for demoCustomer
  await Address.insertMany([
    {
      user: demoCustomer._id,
      fullName: 'Aarav Sharma',
      phone: '+91 98201 10001',
      email: 'customer@stockflow.in',
      line1: 'Flat 1402, Oberoi Woods, Goregaon East',
      landmark: 'Near Oberoi Mall',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '400063',
      addressType: 'Home',
      isDefault: true,
    },
    {
      user: demoCustomer._id,
      fullName: 'Aarav Sharma',
      phone: '+91 98201 10001',
      email: 'customer@stockflow.in',
      line1: 'Level 8, One BKC Corporate Park, Bandra Kurla Complex',
      landmark: 'Opposite Asian Heart Institute',
      city: 'Mumbai',
      state: 'Maharashtra',
      stateCode: '27',
      pincode: '400051',
      addressType: 'Work',
      isDefault: false,
    },
  ]);

  // 4. Create 10 Categories & 12 Brands
  const categories = await Category.insertMany(CATEGORIES_DATA);
  const brands = await Brand.insertMany(BRANDS_DATA);
  const brandMap = new Map(brands.map((b) => [b.name.toLowerCase(), b._id]));

  // 5. Create 60 Electronics Products
  const productDocsToInsert = PRODUCTS_CATALOG.map((p, index) => {
    const cat = categories[p.catIdx];
    const seq = String(index + 1001).padStart(4, '0');
    const sku = `${cat.code.replace('CAT-', '')}-${p.brand.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase()}-${seq}`;
    const barcode = `89010580${String(index + 10001).padStart(5, '0')}`;
    const pPaise = toPaise(p.purchasePrice);
    const sPaise = toPaise(p.sellingPrice);
    const mPaise = toPaise(p.mrp || Math.round(p.sellingPrice * 1.18));
    const discountPct = Math.round(((mPaise - sPaise) / mPaise) * 100);
    const gallery = CATEGORY_IMAGE_GALLERIES[p.catIdx] || CATEGORY_IMAGE_GALLERIES[1];
    const primaryImg = gallery[index % gallery.length];

    return {
      name: p.name,
      shortDescription: `Official ${p.brand} ${p.name} with GST Tax Invoice, 1-Year Manufacturer Warranty, and Express Delivery.`,
      description: `Experience flagship performance with the ${p.name} by ${p.brand}. Engineered for discerning professionals, creators, and tech enthusiasts, this product delivers industry-leading reliability, official India warranty coverage, and verified quality assurance from StockFlow Smart Commerce.`,
      sku,
      barcode,
      category: cat._id,
      subcategory: cat.name,
      brand: p.brand,
      brandRef: brandMap.get(p.brand.toLowerCase()) || null,
      imageUrl: primaryImg,
      thumbnailUrl: primaryImg,
      images: gallery,
      highlights: [
        `100% Genuine ${p.brand} Sealed Retail Unit with Official GST Invoice`,
        ...(p.specs || []).map((s) => `${s.key}: ${s.value}`),
        'Free Express Insured Doorstep Delivery & 7-Day Easy Replacement',
      ],
      specifications: [
        { key: 'Brand', value: p.brand },
        { key: 'Model / SKU', value: sku },
        ...(p.specs || []),
        { key: 'Warranty', value: '1 Year Official Manufacturer Warranty' },
        { key: 'In The Box', value: `${p.name}, Quick Start Guide, Warranty Card` },
      ],
      colorOptions: ['Space Black', 'Titanium Silver', 'Midnight Blue'],
      storageOptions: p.catIdx <= 1 || p.catIdx === 3 ? ['256GB', '512GB', '1TB'] : ['Standard Edition'],
      unit: 'pcs',
      hsnCode: p.catIdx === 0 ? '8517' : p.catIdx === 2 ? '8528' : '8471',
      purchasePricePaise: pPaise,
      sellingPricePaise: sPaise,
      mrpPaise: mPaise,
      discountPct,
      weightedAvgCostPaise: pPaise,
      taxRate: p.taxRate || 18,
      reorderLevel: 10,
      isFeatured: Boolean(p.featured),
      isTrending: Boolean(p.trending),
      isBestDeal: Boolean(p.deal),
      ratingAvg: Number((4.3 + (index % 7) * 0.1).toFixed(1)),
      reviewCount: 4 + (index % 18),
      soldCount: 18 + (index % 65),
      publicationStatus: 'Published',
      status: 'active',
      isArchived: false,
      createdBy: adminUser._id,
    };
  });

  const products = await Product.insertMany(productDocsToInsert);

  // 6. Initialize Inventory across 3 Warehouses
  const inventoryDocs = [];
  const movementDocs = [];
  const inventoryMap = new Map();

  products.forEach((prod, idx) => {
    warehouses.forEach((wh, wIdx) => {
      let openingQty = 35 + ((idx * 7 + wIdx * 11) % 45);
      if (wIdx === 0) {
        if (idx === 19 || idx === 38) openingQty = 0; // Out-of-stock alerts in Mumbai Hub
        else if (idx === 4 || idx === 11 || idx === 25 || idx === 33 || idx === 47) openingQty = 4; // Low stock alerts
      }
      const key = `${prod._id}_${wh._id}`;
      inventoryMap.set(key, openingQty);

      inventoryDocs.push({
        product: prod._id,
        warehouse: wh._id,
        quantity: openingQty,
        reservedQuantity: 0,
        openingStock: openingQty,
        binLocation: `${['A', 'B', 'C', 'D'][idx % 4]}-${String((idx % 12) + 1).padStart(2, '0')}`,
        lastMovementAt: new Date(Date.now() - 120 * 24 * 3600 * 1000),
      });

      if (openingQty > 0) {
        movementDocs.push({
          product: prod._id,
          warehouse: wh._id,
          movementType: MOVEMENT_TYPES.OPENING,
          previousQuantity: 0,
          movementQuantity: openingQty,
          updatedQuantity: openingQty,
          unitCostPaise: prod.purchasePricePaise,
          referenceType: 'OPENING',
          referenceId: prod._id,
          referenceNumber: prod.sku,
          reason: 'Opening fiscal inventory balance',
          performedBy: adminUser._id,
          createdAt: new Date(Date.now() - 120 * 24 * 3600 * 1000),
        });
      }
    });
  });

  // 7. Create 15 Suppliers & 30 Customers
  const suppliers = await Supplier.insertMany(
    SUPPLIERS_DATA.map((s, idx) => ({
      name: s.name,
      companyName: s.companyName,
      code: `SUP-${String(idx + 101).padStart(3, '0')}`,
      email: s.email,
      phone: s.phone,
      gstin: s.gstin,
      contactPerson: s.name,
      address: {
        line1: `Industrial Area Phase ${(idx % 3) + 1}`,
        city: s.city,
        state: s.state,
        stateCode: s.stateCode,
        pincode: `4000${String(10 + idx).padStart(2, '0')}`,
      },
      openingBalancePaise: 0,
      totalPurchasesPaise: 0,
      totalPaymentsPaise: 0,
      outstandingBalancePaise: 0,
      status: 'active',
    }))
  );

  const customers = await Customer.insertMany(
    CUSTOMERS_DATA.map((c, idx) => {
      const addr = {
        line1: `Suite ${101 + idx}, Commercial Business Park`,
        city: c.city,
        state: c.state,
        stateCode: c.stateCode,
        pincode: `4000${String(20 + idx).padStart(2, '0')}`,
      };
      return {
        name: c.name,
        companyName: c.companyName,
        code: `CUS-${String(idx + 1001).padStart(4, '0')}`,
        email: c.email,
        phone: c.phone,
        gstin: c.gstin,
        billingAddress: addr,
        shippingAddress: addr,
        openingBalancePaise: 0,
        totalPurchasesPaise: 0,
        totalPaymentsPaise: 0,
        outstandingBalancePaise: 0,
        status: 'active',
      };
    })
  );

  // 8. Generate 30 Purchase Records
  const purchasesToInsert = [];
  const paymentsToInsert = [];
  let paymentSeq = 10001;
  const supplierTotals = new Map();
  suppliers.forEach((s) => supplierTotals.set(String(s._id), { purchases: 0, payments: 0, balance: 0 }));

  for (let i = 0; i < 30; i++) {
    const supplier = suppliers[i % suppliers.length];
    const warehouse = warehouses[i % warehouses.length];
    const purchaseDate = new Date(Date.now() - (95 - i * 3) * 24 * 3600 * 1000);
    const prod = products[(i * 2) % products.length];
    const qty = 8 + (i % 6);
    const calc = calculateLineTax({
      quantity: qty,
      unitPricePaise: prod.purchasePricePaise,
      discountPaise: 0,
      taxRate: prod.taxRate,
    });

    const grandTotalPaise = calc.lineTotalPaise;
    const status = i === 29 ? PURCHASE_STATUS.ORDERED : PURCHASE_STATUS.RECEIVED;
    const paidAmountPaise = i % 4 === 0 ? Math.round(grandTotalPaise * 0.5) : grandTotalPaise;
    const balanceDuePaise = grandTotalPaise - paidAmountPaise;
    const paymentStatus = balanceDuePaise === 0 ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.PARTIALLY_PAID;
    const purchaseId = new mongoose.Types.ObjectId();
    const purchaseNumber = `PO-2026-${String(1001 + i).padStart(4, '0')}`;

    purchasesToInsert.push({
      _id: purchaseId,
      purchaseNumber,
      supplier: supplier._id,
      warehouse: warehouse._id,
      status,
      paymentStatus,
      items: [
        {
          product: prod._id,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit,
          quantity: qty,
          returnedQuantity: 0,
          unitPricePaise: prod.purchasePricePaise,
          discountPaise: 0,
          taxableAmountPaise: calc.taxableAmountPaise,
          taxRate: prod.taxRate,
          taxAmountPaise: calc.taxAmountPaise,
          lineTotalPaise: calc.lineTotalPaise,
        },
      ],
      subtotalPaise: calc.grossPaise,
      discountTotalPaise: 0,
      taxTotalPaise: calc.taxAmountPaise,
      shippingChargesPaise: 0,
      grandTotalPaise,
      paidAmountPaise,
      balanceDuePaise,
      paymentMethod: 'BANK_TRANSFER',
      supplierInvoiceNumber: `SUP-INV-${3000 + i}`,
      purchaseDate,
      receivedAt: status === PURCHASE_STATUS.RECEIVED ? purchaseDate : null,
      receivedBy: managerUser._id,
      createdBy: managerUser._id,
      createdAt: purchaseDate,
    });

    const supStat = supplierTotals.get(String(supplier._id));
    supStat.purchases += grandTotalPaise;
    supStat.payments += paidAmountPaise;
    supStat.balance += balanceDuePaise;

    if (paidAmountPaise > 0) {
      paymentsToInsert.push({
        paymentNumber: `PAY-${String(paymentSeq++).padStart(5, '0')}`,
        partyType: 'SUPPLIER',
        supplier: supplier._id,
        referenceType: 'PURCHASE',
        purchase: purchaseId,
        amountPaise: paidAmountPaise,
        paymentMethod: 'BANK_TRANSFER',
        referenceNumber: purchaseNumber,
        paymentDate: purchaseDate,
        notes: `Supplier settlement for ${purchaseNumber}`,
        recordedBy: managerUser._id,
        createdAt: purchaseDate,
      });
    }
  }

  // 9. Generate 30 Offline POS Sales & Invoices
  const salesToInsert = [];
  const invoicesToInsert = [];
  const customerTotals = new Map();
  customers.forEach((c) => customerTotals.set(String(c._id), { purchases: 0, payments: 0, balance: 0 }));

  for (let i = 0; i < 30; i++) {
    const customer = customers[i % customers.length];
    const warehouse = warehouses[i % warehouses.length];
    const saleDate = new Date(Date.now() - (60 - i * 2) * 24 * 3600 * 1000);
    const prod = products[(i * 2 + 1) % products.length];
    const qty = 1 + (i % 2);
    const supplyType =
      customer.billingAddress.stateCode !== warehouse.address.stateCode ? 'INTER_STATE' : 'INTRA_STATE';

    const calc = calculateLineTax({
      quantity: qty,
      unitPricePaise: prod.sellingPricePaise,
      discountPaise: 0,
      taxRate: prod.taxRate,
      supplyType,
    });

    const cogsTotalPaise = qty * prod.weightedAvgCostPaise;
    const grossProfitPaise = calc.taxableAmountPaise - cogsTotalPaise;
    const saleId = new mongoose.Types.ObjectId();
    const invoiceId = new mongoose.Types.ObjectId();
    const saleNumber = `SL-2026-${String(10001 + i).padStart(5, '0')}`;
    const invoiceNumber = `INV-2026-${String(1001 + i).padStart(4, '0')}`;

    const saleItem = {
      product: prod._id,
      name: prod.name,
      sku: prod.sku,
      hsnCode: prod.hsnCode,
      unit: prod.unit,
      quantity: qty,
      returnedQuantity: 0,
      unitPricePaise: prod.sellingPricePaise,
      costPricePaise: prod.weightedAvgCostPaise,
      discountPaise: 0,
      taxableAmountPaise: calc.taxableAmountPaise,
      taxRate: prod.taxRate,
      cgstPaise: calc.cgstPaise,
      sgstPaise: calc.sgstPaise,
      igstPaise: calc.igstPaise,
      taxAmountPaise: calc.taxAmountPaise,
      lineTotalPaise: calc.lineTotalPaise,
    };

    const customerSnapshot = {
      name: customer.name,
      companyName: customer.companyName,
      phone: customer.phone,
      email: customer.email,
      gstin: customer.gstin,
      state: customer.billingAddress.state,
      stateCode: customer.billingAddress.stateCode,
      address: `${customer.billingAddress.line1}, ${customer.billingAddress.city}`,
    };

    salesToInsert.push({
      _id: saleId,
      saleNumber,
      customer: customer._id,
      customerSnapshot,
      warehouse: warehouse._id,
      channel: 'POS',
      status: SALE_STATUS.COMPLETED,
      paymentStatus: PAYMENT_STATUS.PAID,
      supplyType,
      items: [saleItem],
      subtotalPaise: calc.grossPaise,
      discountTotalPaise: 0,
      taxableTotalPaise: calc.taxableAmountPaise,
      cgstTotalPaise: calc.cgstPaise,
      sgstTotalPaise: calc.sgstPaise,
      igstTotalPaise: calc.igstPaise,
      taxTotalPaise: calc.taxAmountPaise,
      additionalChargesPaise: 0,
      grandTotalPaise: calc.lineTotalPaise,
      cogsTotalPaise,
      grossProfitPaise,
      paidAmountPaise: calc.lineTotalPaise,
      balanceDuePaise: 0,
      paymentMethod: i % 2 === 0 ? 'UPI' : 'CARD',
      invoice: invoiceId,
      saleDate,
      completedAt: saleDate,
      createdBy: staffUser._id,
      createdAt: saleDate,
    });

    invoicesToInsert.push({
      _id: invoiceId,
      invoiceNumber,
      sourceType: 'POS_SALE',
      sale: saleId,
      customer: customer._id,
      warehouse: warehouse._id,
      invoiceDate: saleDate,
      dueDate: saleDate,
      sellerSnapshot: {
        companyName: settings.companyName,
        address: settings.address.line1,
        city: settings.address.city,
        state: settings.address.state,
        stateCode: settings.address.stateCode,
        pincode: settings.address.pincode,
        phone: settings.phone,
        email: settings.email,
        gstin: settings.gstin,
      },
      buyerSnapshot: customerSnapshot,
      supplyType,
      items: [saleItem],
      subtotalPaise: calc.grossPaise,
      discountTotalPaise: 0,
      taxableTotalPaise: calc.taxableAmountPaise,
      cgstTotalPaise: calc.cgstPaise,
      sgstTotalPaise: calc.sgstPaise,
      igstTotalPaise: calc.igstPaise,
      taxTotalPaise: calc.taxAmountPaise,
      additionalChargesPaise: 0,
      grandTotalPaise: calc.lineTotalPaise,
      paidAmountPaise: calc.lineTotalPaise,
      balanceDuePaise: 0,
      paymentStatus: PAYMENT_STATUS.PAID,
      paymentMethod: i % 2 === 0 ? 'UPI' : 'CARD',
      status: 'Issued',
      createdAt: saleDate,
    });

    const cStat = customerTotals.get(String(customer._id));
    cStat.purchases += calc.lineTotalPaise;
    cStat.payments += calc.lineTotalPaise;
  }

  // 10. Generate 50 Demonstration Online Customer Orders across statuses
  const ordersToInsert = [];
  const orderStatusesCycle = [
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.SHIPPED,
    ORDER_STATUS.PACKED,
    ORDER_STATUS.CONFIRMED,
    ORDER_STATUS.OUT_FOR_DELIVERY,
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.CANCELLED,
  ];

  for (let i = 0; i < 50; i++) {
    const custUser = customerUsers[i % customerUsers.length];
    const custMeta = CUSTOMERS_DATA[i % CUSTOMERS_DATA.length];
    const prod = products[i % products.length];
    const qty = 1;
    const orderDate = new Date(Date.now() - (50 - i) * 24 * 3600 * 1000);
    const status = orderStatusesCycle[i % orderStatusesCycle.length];
    const paymentMethod = i % 2 === 0 ? 'RAZORPAY' : 'COD';
    const paymentStatus =
      status === ORDER_STATUS.CANCELLED
        ? ORDER_PAYMENT_STATUS.REFUNDED
        : paymentMethod === 'RAZORPAY' || status === ORDER_STATUS.DELIVERED
        ? ORDER_PAYMENT_STATUS.PAID
        : ORDER_PAYMENT_STATUS.PENDING;

    const calc = calculateLineTax({
      quantity: qty,
      unitPricePaise: prod.sellingPricePaise,
      discountPaise: 0,
      taxRate: prod.taxRate,
      supplyType: 'INTRA_STATE',
    });

    const cogsPaise = qty * prod.weightedAvgCostPaise;
    const gpPaise = calc.taxableAmountPaise - cogsPaise;
    const orderId = new mongoose.Types.ObjectId();
    const orderInvoiceId = new mongoose.Types.ObjectId();
    const orderNumber = `ORD-2026-${String(10001 + i).padStart(5, '0')}`;
    const orderInvNumber = `INV-2026-EC-${String(1051 + i).padStart(4, '0')}`;

    const timeline = [
      {
        status: 'Order Placed',
        note: `Order placed via ${paymentMethod}`,
        updatedBy: custUser.name,
        timestamp: orderDate,
      },
      {
        status: 'Confirmed',
        note: 'Order confirmed & stock allocated',
        updatedBy: 'System',
        timestamp: new Date(orderDate.getTime() + 1800 * 1000),
      },
    ];

    if (['Packed', 'Shipped', 'Out for Delivery', 'Delivered'].includes(status)) {
      timeline.push({
        status: 'Packed',
        note: 'Quality checked & packed at Mumbai Central Hub',
        updatedBy: 'Kabir Verma (POS Staff)',
        timestamp: new Date(orderDate.getTime() + 4 * 3600 * 1000),
      });
    }
    if (['Shipped', 'Out for Delivery', 'Delivered'].includes(status)) {
      timeline.push({
        status: 'Shipped',
        note: 'Dispatched via BlueDart Express Air',
        updatedBy: 'Riya Kulkarni (Manager)',
        timestamp: new Date(orderDate.getTime() + 14 * 3600 * 1000),
      });
    }
    if (['Out for Delivery', 'Delivered'].includes(status)) {
      timeline.push({
        status: 'Out for Delivery',
        note: 'Out for doorstep delivery',
        updatedBy: 'Logistics Partner',
        timestamp: new Date(orderDate.getTime() + 28 * 3600 * 1000),
      });
    }
    if (status === 'Delivered') {
      timeline.push({
        status: 'Delivered',
        note: 'Package handed over to customer',
        updatedBy: 'Delivery Agent',
        timestamp: new Date(orderDate.getTime() + 34 * 3600 * 1000),
      });
    }
    if (status === 'Cancelled') {
      timeline.push({
        status: 'Cancelled',
        note: 'Cancelled upon customer request; stock restored',
        updatedBy: custUser.name,
        timestamp: new Date(orderDate.getTime() + 2 * 3600 * 1000),
      });
    }

    const orderItem = {
      product: prod._id,
      name: prod.name,
      slug: prod.slug,
      sku: prod.sku,
      brand: prod.brand,
      imageUrl: prod.thumbnailUrl || prod.imageUrl,
      hsnCode: prod.hsnCode,
      unit: prod.unit,
      quantity: qty,
      mrpPaise: prod.mrpPaise,
      unitPricePaise: prod.sellingPricePaise,
      costPricePaise: prod.weightedAvgCostPaise,
      discountPaise: 0,
      taxableAmountPaise: calc.taxableAmountPaise,
      taxRate: prod.taxRate,
      cgstPaise: calc.cgstPaise,
      sgstPaise: calc.sgstPaise,
      igstPaise: 0,
      taxAmountPaise: calc.taxAmountPaise,
      lineTotalPaise: calc.lineTotalPaise,
    };

    ordersToInsert.push({
      _id: orderId,
      orderNumber,
      user: custUser._id,
      warehouse: whMum._id,
      items: [orderItem],
      deliveryAddress: {
        fullName: custUser.name.replace(' (Customer)', ''),
        phone: custMeta.phone,
        email: custUser.email,
        line1: 'Flat 1402, Oberoi Woods, Goregaon East',
        landmark: 'Near Oberoi Mall',
        city: custMeta.city,
        state: custMeta.state,
        stateCode: custMeta.stateCode,
        pincode: '400063',
        addressType: 'Home',
      },
      supplyType: 'INTRA_STATE',
      subtotalPaise: calc.taxableAmountPaise,
      discountTotalPaise: Math.max(0, prod.mrpPaise - prod.sellingPricePaise),
      couponCode: '',
      couponDiscountPaise: 0,
      taxableTotalPaise: calc.taxableAmountPaise,
      cgstTotalPaise: calc.cgstPaise,
      sgstTotalPaise: calc.sgstPaise,
      igstTotalPaise: 0,
      taxTotalPaise: calc.taxAmountPaise,
      shippingChargesPaise: 0,
      grandTotalPaise: calc.lineTotalPaise,
      cogsTotalPaise: cogsPaise,
      grossProfitPaise: gpPaise,
      paymentMethod,
      paymentStatus,
      orderStatus: status,
      stockDeducted: true,
      stockRestored: status === 'Cancelled',
      invoice: orderInvoiceId,
      timeline,
      deliveredAt: status === 'Delivered' ? new Date(orderDate.getTime() + 34 * 3600 * 1000) : null,
      isDemo: true,
      createdAt: orderDate,
      updatedAt: orderDate,
    });

    invoicesToInsert.push({
      _id: orderInvoiceId,
      invoiceNumber: orderInvNumber,
      sourceType: 'ONLINE_ORDER',
      order: orderId,
      user: custUser._id,
      warehouse: whMum._id,
      invoiceDate: orderDate,
      dueDate: orderDate,
      sellerSnapshot: {
        companyName: settings.companyName,
        address: settings.address.line1,
        city: settings.address.city,
        state: settings.address.state,
        stateCode: settings.address.stateCode,
        pincode: settings.address.pincode,
        phone: settings.phone,
        email: settings.email,
        gstin: settings.gstin,
      },
      buyerSnapshot: {
        name: custUser.name.replace(' (Customer)', ''),
        address: `Flat 1402, Oberoi Woods, ${custMeta.city}, ${custMeta.state} - 400063`,
        state: custMeta.state,
        stateCode: custMeta.stateCode,
        phone: custMeta.phone,
        email: custUser.email,
      },
      supplyType: 'INTRA_STATE',
      items: [orderItem],
      subtotalPaise: calc.taxableAmountPaise,
      discountTotalPaise: 0,
      taxableTotalPaise: calc.taxableAmountPaise,
      cgstTotalPaise: calc.cgstPaise,
      sgstTotalPaise: calc.sgstPaise,
      igstTotalPaise: 0,
      taxTotalPaise: calc.taxAmountPaise,
      additionalChargesPaise: 0,
      grandTotalPaise: calc.lineTotalPaise,
      paidAmountPaise: paymentStatus === 'Paid' ? calc.lineTotalPaise : 0,
      balanceDuePaise: paymentStatus === 'Paid' ? 0 : calc.lineTotalPaise,
      paymentStatus: paymentStatus === 'Paid' ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.UNPAID,
      paymentMethod,
      status: status === 'Cancelled' ? 'Cancelled' : 'Issued',
      createdAt: orderDate,
    });
  }

  await Inventory.insertMany(inventoryDocs);
  await Purchase.insertMany(purchasesToInsert);
  await Sale.insertMany(salesToInsert);
  await Order.insertMany(ordersToInsert);
  await Invoice.insertMany(invoicesToInsert);
  await Payment.insertMany(paymentsToInsert);
  await StockMovement.insertMany(movementDocs);

  for (const sup of suppliers) {
    const t = supplierTotals.get(String(sup._id));
    await Supplier.findByIdAndUpdate(sup._id, {
      $set: {
        totalPurchasesPaise: t.purchases,
        totalPaymentsPaise: t.payments,
        outstandingBalancePaise: t.balance,
      },
    });
  }

  for (const cust of customers) {
    const t = customerTotals.get(String(cust._id));
    await Customer.findByIdAndUpdate(cust._id, {
      $set: {
        totalPurchasesPaise: t.purchases,
        totalPaymentsPaise: t.payments,
        outstandingBalancePaise: t.balance,
      },
    });
  }

  // 11. Seed Storefront Promotional Banners
  await Banner.insertMany([
    {
      title: 'Next-Gen Flagship Laptops & AI Workstations',
      subtitle: 'Save up to ₹25,000 on MacBook Pro M3, ThinkPad X1 Carbon, and ROG Zephyrus OLED with instant GST Input Tax Credit.',
      badgeText: 'FLAGSHIP TECH FEST 2026',
      buttonText: 'Explore Laptops',
      linkUrl: '/category/laptops',
      imageUrl: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=1400&q=85',
      mobileImageUrl: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?auto=format&fit=crop&w=800&q=80',
      position: 'HERO',
      displayOrder: 1,
      bgGradient: 'from-slate-950 via-blue-950 to-indigo-950',
      isActive: true,
    },
    {
      title: 'iPhone 16 Pro & Galaxy S24 Ultra Titanium Series',
      subtitle: 'Experience pro-grade 200MP computational photography, 120Hz ProMotion displays, and same-day insured express dispatch.',
      badgeText: 'PREMIER SMARTPHONE LAUNCH',
      buttonText: 'Shop Smartphones',
      linkUrl: '/category/mobiles',
      imageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=1400&q=85',
      mobileImageUrl: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80',
      position: 'HERO',
      displayOrder: 2,
      bgGradient: 'from-slate-900 via-indigo-950 to-slate-950',
      isActive: true,
    },
    {
      title: 'Audiophile ANC Headphones & Next-Gen PS5 Gaming',
      subtitle: 'Sony WH-1000XM5, Bose QuietComfort Ultra, and PlayStation 5 Slim consoles with official manufacturer warranty.',
      badgeText: 'AUDIO & GAMING ARENA',
      buttonText: 'View Audio & Gaming',
      linkUrl: '/category/headphones',
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1400&q=85',
      mobileImageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=80',
      position: 'HERO',
      displayOrder: 3,
      bgGradient: 'from-blue-950 via-slate-950 to-purple-950',
      isActive: true,
    },
    {
      title: 'Extra 10% Instant Discount with Coupon TECH10',
      subtitle: 'Valid on orders above ₹15,000 across Monitors, SSD Storage, Tablets, and Creator Cameras.',
      badgeText: 'LIMITED TIME COUPON',
      buttonText: 'Claim Today’s Deals',
      linkUrl: '/deals',
      imageUrl: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=1200&q=80',
      position: 'MID_PROMO',
      displayOrder: 1,
      bgGradient: 'from-blue-600 to-indigo-700',
      isActive: true,
    },
  ]);

  // 12. Seed Discount Coupons
  await Coupon.insertMany([
    {
      code: 'TECH10',
      title: '10% Off Electronics (Up to ₹5,000)',
      description: 'Get 10% instant discount up to ₹5,000 on orders above ₹10,000',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      minOrderAmountPaise: toPaise(10000),
      maxDiscountPaise: toPaise(5000),
      expiryDate: new Date(Date.now() + 180 * 24 * 3600 * 1000),
      usageLimit: 1000,
      perCustomerLimit: 5,
      status: 'active',
    },
    {
      code: 'WELCOME500',
      title: 'Flat ₹500 Off First Order',
      description: 'Flat ₹500 off on any electronics purchase above ₹2,500',
      discountType: 'FIXED',
      discountValue: 500,
      minOrderAmountPaise: toPaise(2500),
      maxDiscountPaise: toPaise(500),
      expiryDate: new Date(Date.now() + 180 * 24 * 3600 * 1000),
      usageLimit: 1000,
      perCustomerLimit: 3,
      status: 'active',
    },
    {
      code: 'PRO2500',
      title: 'Flat ₹2,500 Off Flagship Laptops & Cameras',
      description: 'Save ₹2,500 on flagship orders above ₹50,000',
      discountType: 'FIXED',
      discountValue: 2500,
      minOrderAmountPaise: toPaise(50000),
      maxDiscountPaise: toPaise(2500),
      expiryDate: new Date(Date.now() + 180 * 24 * 3600 * 1000),
      usageLimit: 500,
      perCustomerLimit: 3,
      status: 'active',
    },
  ]);

  // 13. Seed Demonstration Customer Reviews (Clearly marked isDemo: true)
  const sampleReviews = [];
  for (let i = 0; i < 18; i++) {
    const prod = products[i];
    const reviewer = customerUsers[i % customerUsers.length];
    sampleReviews.push({
      product: prod._id,
      user: reviewer._id,
      userName: `${reviewer.name.replace(' (Customer)', '')} (Demo Verified Buyer)`,
      rating: i % 3 === 0 ? 5 : 4,
      title: i % 2 === 0 ? 'Outstanding build quality & genuine sealed unit!' : 'Fast delivery with proper GST tax invoice',
      comment: `Purchased the ${prod.name} from StockFlow Smart Commerce. Arrived in factory-sealed packaging with official ${prod.brand} warranty and downloadable GST tax invoice. Performance exceeds expectations! [Demonstration Review Data]`,
      isVerifiedPurchase: true,
      isDemo: true,
      status: 'approved',
    });
  }
  await Review.insertMany(sampleReviews);

  // 14. Seed Notifications for Admin & Demo Customer
  await Notification.insertMany([
    {
      targetAudience: 'ADMIN',
      type: 'ORDER_PLACED',
      severity: 'info',
      title: 'New Online Order ORD-2026-10050 Received',
      message: 'Aarav Sharma placed a confirmed online order. Ready for packing at Mumbai Central Hub.',
      isRead: false,
    },
    {
      targetAudience: 'ADMIN',
      type: 'OUT_OF_STOCK',
      severity: 'critical',
      title: `Out of Stock: ${products[19].name}`,
      message: `${products[19].name} (${products[19].sku}) has 0 units available at ${whMum.name}.`,
      dedupeKey: `STOCK_${products[19]._id}_${whMum._id}`,
      resourceType: 'Product',
      resourceId: products[19]._id,
      isRead: false,
    },
    {
      targetAudience: 'ADMIN',
      type: 'LOW_STOCK',
      severity: 'warning',
      title: `Low Stock Alert: ${products[4].name}`,
      message: `${products[4].name} has only 4 units remaining at ${whMum.name}.`,
      dedupeKey: `STOCK_${products[4]._id}_${whMum._id}`,
      resourceType: 'Product',
      resourceId: products[4]._id,
      isRead: false,
    },
    {
      targetAudience: 'CUSTOMER',
      recipientUser: demoCustomer._id,
      type: 'ORDER_SHIPPED',
      severity: 'success',
      title: 'Your Order ORD-2026-10003 Has Been Shipped!',
      message: 'Your electronics package has been dispatched from Mumbai Central Hub via express air courier.',
      isRead: false,
    },
  ]);

  return {
    usersCount: users.length,
    categoriesCount: categories.length,
    brandsCount: brands.length,
    productsCount: products.length,
    warehousesCount: warehouses.length,
    suppliersCount: suppliers.length,
    customersCount: customers.length,
    purchasesCount: purchasesToInsert.length,
    posSalesCount: salesToInsert.length,
    onlineOrdersCount: ordersToInsert.length,
  };
};

module.exports = { seedDatabase };
