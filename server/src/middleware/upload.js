const multer = require('multer');
const path = require('path');
const fs = require('fs');
const os = require('os');
const ApiError = require('../utils/ApiError');

// Use /tmp in Vercel Serverless environment since root filesystem is read-only on Vercel
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const uploadDir = isServerless ? path.join(os.tmpdir(), 'stockflow-uploads') : path.join(__dirname, '../../uploads');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const imageFileFilter = (req, file, cb) => {
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedMimeTypes.includes(file.mimetype) && ['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid image format. Allowed: JPG, PNG, WEBP (SVG blocked for XSS prevention).'), false);
  }
};

const excelFileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'text/csv',
  ];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowedMimeTypes.includes(file.mimetype) || ['.xlsx', '.xls', '.csv'].includes(ext)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Invalid spreadsheet format. Please upload an .xlsx or .csv file.'), false);
  }
};

const uploadImage = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024, files: 1 }, // 4 MB limit (Vercel payload safe)
  fileFilter: imageFileFilter,
});

const uploadExcel = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024, files: 1 }, // 4 MB limit
  fileFilter: excelFileFilter,
});

module.exports = {
  uploadImage,
  uploadExcel,
  uploadDir,
};
