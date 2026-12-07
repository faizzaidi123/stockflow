/**
 * Monetary utility functions using integer minor units (Paise: 1 INR = 100 Paise)
 * Prevents IEEE-754 floating point inaccuracies across tax, discount, and WAC calculations.
 */

const toPaise = (rupees) => {
  if (rupees === null || rupees === undefined || rupees === '') return 0;
  const num = Number(rupees);
  if (Number.isNaN(num)) return 0;
  return Math.round(num * 100);
};

const toRupees = (paise) => {
  if (paise === null || paise === undefined) return 0;
  return Number((Number(paise) / 100).toFixed(2));
};

const formatINR = (paise) => {
  const rupees = toRupees(paise);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rupees);
};

/**
 * Calculates GST split (CGST + SGST for Intra-state, IGST for Inter-state)
 * Guarantees cgstPaise + sgstPaise === taxAmountPaise even for odd paise amounts.
 */
const calculateLineTax = ({
  quantity,
  unitPricePaise,
  discountPaise = 0,
  taxRate = 18,
  supplyType = 'INTRA_STATE',
}) => {
  const grossPaise = Math.round(quantity * unitPricePaise);
  const clampedDiscountPaise = Math.min(Math.max(0, Math.round(discountPaise)), grossPaise);
  const taxableAmountPaise = grossPaise - clampedDiscountPaise;
  const taxAmountPaise = Math.round((taxableAmountPaise * Number(taxRate)) / 100);

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (supplyType === 'INTER_STATE') {
    igstPaise = taxAmountPaise;
  } else {
    cgstPaise = Math.floor(taxAmountPaise / 2);
    sgstPaise = taxAmountPaise - cgstPaise;
  }

  const lineTotalPaise = taxableAmountPaise + taxAmountPaise;

  return {
    grossPaise,
    discountPaise: clampedDiscountPaise,
    taxableAmountPaise,
    taxRate: Number(taxRate),
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxAmountPaise,
    lineTotalPaise,
  };
};

/**
 * Calculates new Weighted-Average Cost (WAC) in paise when receiving stock.
 */
const calculateWeightedAverageCost = ({
  currentStock,
  currentWacPaise,
  receivedQty,
  receivedUnitCostPaise,
}) => {
  const safeCurrentStock = Math.max(0, Number(currentStock) || 0);
  const safeReceivedQty = Math.max(0, Number(receivedQty) || 0);
  if (safeCurrentStock + safeReceivedQty === 0) {
    return Math.round(receivedUnitCostPaise || currentWacPaise || 0);
  }
  const totalExistingValue = safeCurrentStock * Math.round(currentWacPaise || 0);
  const totalIncomingValue = safeReceivedQty * Math.round(receivedUnitCostPaise || 0);
  return Math.round((totalExistingValue + totalIncomingValue) / (safeCurrentStock + safeReceivedQty));
};

module.exports = {
  toPaise,
  toRupees,
  formatINR,
  calculateLineTax,
  calculateWeightedAverageCost,
};
