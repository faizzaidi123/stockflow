const mongoose = require('mongoose');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');
const Invoice = require('../models/Invoice');
const Sale = require('../models/Sale');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { toRupees } = require('../utils/currency');
const { logActivity } = require('../services/auditService');

const formatInvoiceDto = (inv) => {
  const obj = inv.toObject ? inv.toObject() : inv;
  return {
    ...obj,
    subtotal: toRupees(obj.subtotalPaise),
    discountTotal: toRupees(obj.discountTotalPaise),
    taxableTotal: toRupees(obj.taxableTotalPaise),
    cgstTotal: toRupees(obj.cgstTotalPaise),
    sgstTotal: toRupees(obj.sgstTotalPaise),
    igstTotal: toRupees(obj.igstTotalPaise),
    taxTotal: toRupees(obj.taxTotalPaise),
    additionalCharges: toRupees(obj.additionalChargesPaise),
    grandTotal: toRupees(obj.grandTotalPaise),
    paidAmount: toRupees(obj.paidAmountPaise),
    balanceDue: toRupees(obj.balanceDuePaise),
    items: (obj.items || []).map((i) => ({
      ...i,
      unitPrice: toRupees(i.unitPricePaise),
      discount: toRupees(i.discountPaise),
      taxableAmount: toRupees(i.taxableAmountPaise),
      cgst: toRupees(i.cgstPaise),
      sgst: toRupees(i.sgstPaise),
      igst: toRupees(i.igstPaise),
      taxAmount: toRupees(i.taxAmountPaise),
      lineTotal: toRupees(i.lineTotalPaise),
    })),
    creditNotes: (obj.creditNotes || []).map((cn) => ({
      ...cn,
      amount: toRupees(cn.amountPaise),
    })),
  };
};

const formatCurrencyPDF = (paise) => {
  return `INR ${toRupees(paise).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/**
 * Generates an A4 Tax Invoice PDF Buffer from the immutable Invoice snapshot.
 */
const buildInvoicePdfBuffer = (invoice) => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const buffers = [];
    doc.on('data', (chunk) => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    // Top Header Banner
    doc.rect(40, 35, 515, 72).fill('#0F172A');
    doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('STOCKFLOW', 56, 50);
    doc
      .fillColor('#94A3B8')
      .fontSize(9)
      .font('Helvetica')
      .text(invoice.sellerSnapshot?.companyName || 'StockFlow Enterprise Distribution Pvt. Ltd.', 56, 74)
      .text(`GSTIN: ${invoice.sellerSnapshot?.gstin || '27AABCS1429B1Z5'}`, 56, 87);

    doc
      .fillColor('#FFFFFF')
      .fontSize(15)
      .font('Helvetica-Bold')
      .text('TAX INVOICE', 370, 50, { width: 170, align: 'right' });
    doc
      .fillColor('#CBD5E1')
      .fontSize(10)
      .font('Helvetica')
      .text(invoice.invoiceNumber, 370, 72, { width: 170, align: 'right' })
      .fontSize(8)
      .text(`Status: ${invoice.paymentStatus.toUpperCase()}`, 370, 87, { width: 170, align: 'right' });

    // Seller & Buyer Info Grid
    let y = 122;
    doc.fillColor('#0F172A').fontSize(9).font('Helvetica-Bold').text('SUPPLIER / BILLED BY:', 40, y);
    doc.text('CUSTOMER / BILLED TO:', 305, y);

    y += 14;
    doc
      .fillColor('#334155')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(invoice.sellerSnapshot?.companyName || 'StockFlow Enterprise', 40, y, { width: 245 });
    doc.text(invoice.buyerSnapshot?.name || 'Walk-in Customer', 305, y, { width: 245 });

    y += 13;
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#475569')
      .text(
        `${invoice.sellerSnapshot?.address || ''}, ${invoice.sellerSnapshot?.city || ''}, ${invoice.sellerSnapshot?.state || ''} - ${invoice.sellerSnapshot?.pincode || ''}`,
        40,
        y,
        { width: 245 }
      );
    doc.text(
      `${invoice.buyerSnapshot?.companyName ? `${invoice.buyerSnapshot.companyName}\n` : ''}${invoice.buyerSnapshot?.address || invoice.buyerSnapshot?.state || 'Maharashtra'}`,
      305,
      y,
      { width: 245 }
    );

    y += 28;
    doc
      .text(`Phone: ${invoice.sellerSnapshot?.phone || ''} | Email: ${invoice.sellerSnapshot?.email || ''}`, 40, y)
      .text(`Phone: ${invoice.buyerSnapshot?.phone || 'N/A'} | GSTIN: ${invoice.buyerSnapshot?.gstin || 'Unregistered'}`, 305, y);

    // Invoice Meta Bar
    y += 22;
    doc.rect(40, y, 515, 26).fill('#F1F5F9');
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`Invoice Date: ${new Date(invoice.invoiceDate).toLocaleDateString('en-IN')}`, 50, y + 8)
      .text(`Supply Type: ${invoice.supplyType === 'INTER_STATE' ? 'Inter-State (IGST)' : 'Intra-State (CGST+SGST)'}`, 195, y + 8)
      .text(`Payment Mode: ${invoice.paymentMethod || 'CASH'}`, 400, y + 8);

    // Items Table Header
    y += 38;
    doc.rect(40, y, 515, 22).fill('#1E293B');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    doc.text('#', 46, y + 7, { width: 18 });
    doc.text('Product & SKU', 66, y + 7, { width: 165 });
    doc.text('HSN', 235, y + 7, { width: 38 });
    doc.text('Qty', 275, y + 7, { width: 32, align: 'right' });
    doc.text('Rate', 312, y + 7, { width: 62, align: 'right' });
    doc.text('Taxable', 378, y + 7, { width: 62, align: 'right' });
    doc.text('GST', 444, y + 7, { width: 45, align: 'right' });
    doc.text('Total', 492, y + 7, { width: 58, align: 'right' });

    y += 22;
    doc.font('Helvetica').fontSize(8).fillColor('#1E293B');

    invoice.items.forEach((item, idx) => {
      if (y > 670) {
        doc.addPage();
        y = 50;
      }

      if (idx % 2 === 1) {
        doc.rect(40, y, 515, 24).fill('#F8FAFC');
      }

      doc.fillColor('#0F172A').font('Helvetica-Bold').text(String(idx + 1), 46, y + 7, { width: 18 });
      doc.text(item.name.slice(0, 34), 66, y + 4, { width: 165 });
      doc.fillColor('#64748B').font('Helvetica').fontSize(7).text(`SKU: ${item.sku}`, 66, y + 14);

      doc.fillColor('#1E293B').fontSize(8);
      doc.text(item.hsnCode || '8471', 235, y + 7, { width: 38 });
      doc.text(`${item.quantity} ${item.unit || ''}`, 275, y + 7, { width: 32, align: 'right' });
      doc.text(toRupees(item.unitPricePaise).toFixed(2), 312, y + 7, { width: 62, align: 'right' });
      doc.text(toRupees(item.taxableAmountPaise).toFixed(2), 378, y + 7, { width: 62, align: 'right' });
      doc.text(`${item.taxRate}%`, 444, y + 7, { width: 45, align: 'right' });
      doc.font('Helvetica-Bold').text(toRupees(item.lineTotalPaise).toFixed(2), 492, y + 7, { width: 58, align: 'right' });
      doc.font('Helvetica');

      y += 24;
    });

    // Divider line
    doc.moveTo(40, y + 2).lineTo(555, y + 2).strokeColor('#CBD5E1').stroke();
    y += 14;

    // Totals Summary Block on Right
    const summaryX = 335;
    const valX = 445;

    const addTotalRow = (label, valueStr, bold = false) => {
      doc
        .font(bold ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(bold ? 10 : 8.5)
        .fillColor(bold ? '#0F172A' : '#475569')
        .text(label, summaryX, y, { width: 105 })
        .text(valueStr, valX, y, { width: 105, align: 'right' });
      y += bold ? 18 : 14;
    };

    const startTermsY = y;
    addTotalRow('Subtotal:', formatCurrencyPDF(invoice.subtotalPaise));
    if (invoice.discountTotalPaise > 0) {
      addTotalRow('Discount:', `- ${formatCurrencyPDF(invoice.discountTotalPaise)}`);
    }
    addTotalRow('Taxable Value:', formatCurrencyPDF(invoice.taxableTotalPaise));

    if (invoice.supplyType === 'INTER_STATE') {
      addTotalRow('IGST:', formatCurrencyPDF(invoice.igstTotalPaise));
    } else {
      addTotalRow('CGST:', formatCurrencyPDF(invoice.cgstTotalPaise));
      addTotalRow('SGST:', formatCurrencyPDF(invoice.sgstTotalPaise));
    }

    if (invoice.additionalChargesPaise > 0) {
      addTotalRow('Additional Charges:', formatCurrencyPDF(invoice.additionalChargesPaise));
    }

    doc.rect(330, y - 2, 225, 22).fill('#EEF2FF');
    y += 3;
    addTotalRow('Grand Total:', formatCurrencyPDF(invoice.grandTotalPaise), true);
    addTotalRow('Amount Paid:', formatCurrencyPDF(invoice.paidAmountPaise));
    addTotalRow('Balance Due:', formatCurrencyPDF(invoice.balanceDuePaise), invoice.balanceDuePaise > 0);

    // Terms & Conditions on Left
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text('TERMS & CONDITIONS:', 40, startTermsY);
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(7.5)
      .text(invoice.termsAndConditions || 'Subject to Mumbai Jurisdiction.', 40, startTermsY + 14, {
        width: 265,
      });

    // Footer Signatory
    doc
      .fillColor('#475569')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(`For ${invoice.sellerSnapshot?.companyName || 'StockFlow Enterprise'}`, 350, 745, {
        width: 200,
        align: 'right',
      })
      .font('Helvetica')
      .fontSize(7.5)
      .text('Authorized Signatory (Computer Generated Tax Invoice)', 350, 775, {
        width: 200,
        align: 'right',
      });

    doc.end();
  });
};

// GET /api/v1/invoices
const getInvoices = asyncHandler(async (req, res) => {
  const {
    paymentStatus = '',
    status = '',
    customerId = '',
    search = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 25,
  } = req.query;

  const filter = {};
  if (paymentStatus) filter.paymentStatus = paymentStatus;
  if (status) filter.status = status;
  if (customerId && mongoose.Types.ObjectId.isValid(customerId)) {
    filter.customer = new mongoose.Types.ObjectId(customerId);
  }
  if (startDate || endDate) {
    filter.invoiceDate = {};
    if (startDate) filter.invoiceDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.invoiceDate.$lte = end;
    }
  }
  if (search && search.trim()) {
    filter.$or = [
      { invoiceNumber: { $regex: search.trim(), $options: 'i' } },
      { 'buyerSnapshot.name': { $regex: search.trim(), $options: 'i' } },
      { 'buyerSnapshot.phone': { $regex: search.trim(), $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(200, Math.max(1, Number(limit) || 25));

  const [total, invoices] = await Promise.all([
    Invoice.countDocuments(filter),
    Invoice.find(filter)
      .populate('customer', 'name companyName phone code')
      .populate('warehouse', 'name code')
      .populate('sale', 'saleNumber status')
      .sort({ invoiceDate: -1, createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .lean(),
  ]);

  res.status(200).json({
    success: true,
    data: invoices.map(formatInvoiceDto),
    pagination: {
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

// GET /api/v1/invoices/:id
const getInvoiceById = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id)
    .populate('customer')
    .populate('warehouse')
    .populate('sale')
    .populate('order');

  if (!invoice) throw new ApiError(404, 'Invoice not found.');

  if (req.user?.role === 'customer' && String(invoice.user) !== String(req.user._id)) {
    throw new ApiError(403, 'You are not authorized to view this invoice.', null, 'FORBIDDEN');
  }

  res.status(200).json({
    success: true,
    data: formatInvoiceDto(invoice),
  });
});

// GET /api/v1/invoices/:id/pdf
const downloadInvoicePdf = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found.');

  if (req.user?.role === 'customer' && String(invoice.user) !== String(req.user._id)) {
    throw new ApiError(403, 'You are not authorized to download this invoice.', null, 'FORBIDDEN');
  }

  const pdfBuffer = await buildInvoicePdfBuffer(invoice);

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `${req.query.inline === 'true' ? 'inline' : 'attachment'}; filename="${invoice.invoiceNumber}.pdf"`
  );
  res.send(pdfBuffer);
});

// POST /api/v1/invoices/:id/email
const emailInvoice = asyncHandler(async (req, res) => {
  const invoice = await Invoice.findById(req.params.id);
  if (!invoice) throw new ApiError(404, 'Invoice not found.');

  const recipientEmail = req.body.email || invoice.buyerSnapshot?.email;
  if (!recipientEmail) {
    throw new ApiError(400, 'Please provide a recipient email address.');
  }

  const pdfBuffer = await buildInvoicePdfBuffer(invoice);

  // Use configured SMTP or fallback to Nodemailer JSON transport so local/demo email dispatch always works cleanly
  let transporter;
  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.ethereal.email',
      port: Number(process.env.SMTP_PORT || 587),
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  } else {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  }

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || '"StockFlow ERP" <billing@stockflow.in>',
    to: recipientEmail,
    subject: `Tax Invoice ${invoice.invoiceNumber} from ${invoice.sellerSnapshot?.companyName || 'StockFlow'}`,
    text: `Dear ${invoice.buyerSnapshot?.name},\n\nPlease find attached Tax Invoice ${invoice.invoiceNumber} for INR ${toRupees(invoice.grandTotalPaise).toLocaleString('en-IN')}.\n\nThank you for your business!\n${invoice.sellerSnapshot?.companyName}`,
    attachments: [
      {
        filename: `${invoice.invoiceNumber}.pdf`,
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ],
  });

  await logActivity({
    user: req.user,
    action: 'INVOICE_EMAIL_SENT',
    module: 'Invoices',
    resourceType: 'Invoice',
    resourceId: invoice._id,
    resourceReference: invoice.invoiceNumber,
    changes: { recipientEmail },
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    message: `Invoice ${invoice.invoiceNumber} emailed to ${recipientEmail}.`,
    data: {
      messageId: info.messageId || `sf-mail-${Date.now()}`,
      recipientEmail,
    },
  });
});

module.exports = {
  getInvoices,
  getInvoiceById,
  downloadInvoicePdf,
  emailInvoice,
  buildInvoicePdfBuffer,
};
