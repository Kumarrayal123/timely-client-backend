// File: utils/payslipStorage.js
const fs = require('fs');
const path = require('path');

// ============================================================
// IMAGE PATHS (portable - project relative)
// ============================================================
const logoPath  = path.join(__dirname, '..', 'images', 'Timelyhealth logo.png');
const stampPath = path.join(__dirname, '..', 'images', 'company-stamp.png');

// ============================================================
// FALLBACK BASE64 (agar file na mile to yeh use hoga)
// NOTE: Yahan aap apni di hui badi base64 string paste kar sakte hain.
// Filhal chhota 1x1 transparent placeholder rakha hai taaki code crash na ho.
// ============================================================
const FALLBACK_LOGO  = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const FALLBACK_STAMP = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const loadImageAsBase64 = (filePath, fallback, label) => {
  try {
    if (fs.existsSync(filePath)) {
      const b64 = `data:image/png;base64,${fs.readFileSync(filePath, { encoding: 'base64' })}`;
      console.log(`✅ ${label} successfully load ho gaya!`);
      return b64;
    } else {
      console.log(`❌ ${label} file NAHI mili. Fallback use ho raha hai. Path:`, filePath);
      return fallback;
    }
  } catch (error) {
    console.log(`❌ ${label} read karne me error:`, error.message);
    return fallback;
  }
};

const generateInvoiceHTML = (employee) => {
  const logoBase64  = loadImageAsBase64(logoPath,  FALLBACK_LOGO,  'Logo');
  const stampBase64 = loadImageAsBase64(stampPath, FALLBACK_STAMP, 'Stamp');

  const templateConfig = {
    companyName: "Timely Health Tech Pvt Ltd",
    address: "H. No: 1-98/9/25/p, # 301, 3rd Floor, Sri Sai Balaji Avenue, Arunodaya Colony, Madhapur, Hyderabad, TG-500081",
  };

  const employeeData = {
    salaryPerMonth: employee.salaryPerMonth || 0,
    basicPay: employee.basicPay || 0,
    hra: employee.hra || 0,
    conveyanceAllowance: employee.conveyanceAllowance || 0,
    medicalAllowance: employee.medicalAllowance || 0,
    performanceAllowance: employee.performanceAllowance || 0,
    specialAllowance: employee.specialAllowance || 0,
    profTax: employee.ptax || 0,
    gmc: employee.gmcAmount || 0,
    otherDeductions: employee.otherDeductions || 0,
    designation: employee.designation || employee.role || "",
    joiningDate: employee.joiningDate || ""
  };

  if (!employeeData.salaryPerMonth || employeeData.salaryPerMonth === 0) {
    return `
      <!DOCTYPE html>
      <html>
      <head><title>Payslip</title></head>
      <body style="font-family: Arial; text-align:center; padding:40px;">
        <h2 style="color:red;">Salary Data Not Available</h2>
        <p>Salary information is not available for ${employee?.name || 'this employee'}.</p>
      </body>
      </html>
    `;
  }

  const daysInMonth = employee.monthDays || 31;
  const dailyRate = parseFloat(employee.salaryPerDay) || (employeeData.salaryPerMonth / daysInMonth);

  const presentDays = employee.presentDays || 0;
  const halfDays = employee.halfDayWorking || 0;
  const actualWeekOffDaysNumeric = employee.weekOffs || 0;
  const holidays = employee.holidayCount || 0;
  const compOffDays = employee.compOffDays || 0;

  const fixedSalary = employeeData.salaryPerMonth || 0;

  const totalPaidDays = presentDays + (halfDays * 0.5) + actualWeekOffDaysNumeric + compOffDays + holidays;
  let lopDays = employee.lopDays || 0;
  let lopAmount = Math.max(0, fixedSalary - employee.calculatedSalary);

  const earningsItems = [];

  if (employeeData.basicPay > 0) earningsItems.push({ label: 'Basic', amount: employeeData.basicPay });
  if (employeeData.hra > 0) earningsItems.push({ label: 'House Rent Allowance', amount: employeeData.hra });
  if (employeeData.conveyanceAllowance > 0) earningsItems.push({ label: 'Conveyance Allowance', amount: employeeData.conveyanceAllowance });
  if (employeeData.medicalAllowance > 0) earningsItems.push({ label: 'Medical Allowance', amount: employeeData.medicalAllowance });
  if (employeeData.performanceAllowance > 0) earningsItems.push({ label: 'Performance Allowance', amount: employeeData.performanceAllowance });
  if (employeeData.specialAllowance > 0) earningsItems.push({ label: 'Special Allowance', amount: employeeData.specialAllowance });

  let currentEarningsSum = earningsItems.reduce((sum, item) => sum + item.amount, 0);
  let remainingAmount = fixedSalary - currentEarningsSum;

  if (remainingAmount > 0.5) {
    earningsItems.push({ label: 'Fixed Allowance', amount: remainingAmount });
  }

  let grossEarnings = earningsItems.reduce((sum, item) => sum + item.amount, 0);

  const otherEarnings = [];
  if (employee.otAmount > 0) {
    otherEarnings.push({ label: 'Over Time Pay', amount: employee.otAmount });
  }
  const totalOtherEarnings = otherEarnings.reduce((sum, item) => sum + item.amount, 0);

  const totalEarningsAmt = grossEarnings + totalOtherEarnings;

  const deductionsItems = [];

  if (employeeData.profTax > 0) deductionsItems.push({ label: 'Professional Tax', amount: employeeData.profTax });
  if (employeeData.gmc > 0) deductionsItems.push({ label: 'GMC', amount: employeeData.gmc });
  if (lopAmount > 0) deductionsItems.push({ label: `Loss of Pay (${Math.round(lopDays * 10)/10} days)`, amount: lopAmount });
  if (employeeData.otherDeductions > 0) deductionsItems.push({ label: 'Other Deductions', amount: employeeData.otherDeductions });

  const totalDeductionsAmt = deductionsItems.reduce((sum, item) => sum + item.amount, 0);
  const finalCalculatedNetPay = totalEarningsAmt - totalDeductionsAmt;

  const numberToWords = (num) => {
    const a = ['','One ','Two ','Three ','Four ', 'Five ','Six ','Seven ','Eight ','Nine ','Ten ','Eleven ','Twelve ','Thirteen ','Fourteen ','Fifteen ','Sixteen ','Seventeen ','Eighteen ','Nineteen '];
    const b = ['', '', 'Twenty','Thirty','Forty','Fifty', 'Sixty','Seventy','Eighty','Ninety'];
    if ((num = Math.abs(Math.round(num)).toString()).length > 9) return 'overflow';
    const n = ('000000000' + num).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
    if (!n) return '';
    let str = '';
    str += (n[1] != 0) ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + 'Crore ' : '';
    str += (n[2] != 0) ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + 'Lakh ' : '';
    str += (n[3] != 0) ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + 'Thousand ' : '';
    str += (n[4] != 0) ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + 'Hundred ' : '';
    str += (n[5] != 0) ? ((str != '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) + 'Rupees Only' : 'Rupees Only';
    return str.trim();
  };

  const monthDisplay = employee.monthFormatted || employee.month;

  let earnRowsHTML = '';
  let maxRows = Math.max(earningsItems.length, deductionsItems.length);

  for (let i = 0; i < maxRows; i++) {
    const earn = earningsItems[i];
    const ded = deductionsItems[i];

    earnRowsHTML += `
      <tr>
        <td style="padding: 8px; border-right: 1px solid #000; word-wrap: break-word; font-size: 12px;">${earn ? earn.label : ''}</td>
        <td style="padding: 8px; text-align: right; border-right: 1px solid #000; font-size: 12px;">${earn ? `₹${earn.amount.toFixed(2)}` : ''}</td>
        <td style="padding: 8px; text-align: right; border-right: 1px solid #000; font-size: 12px;">${earn ? `₹${earn.amount.toFixed(2)}` : ''}</td>
        <td style="padding: 8px; border-right: 1px solid #000; word-wrap: break-word; font-size: 12px;">${ded ? ded.label : ''}</td>
        <td style="padding: 8px; text-align: right; border-right: 1px solid #000; font-size: 12px;">${ded ? `₹${ded.amount.toFixed(2)}` : ''}</td>
        <td style="padding: 8px; text-align: right; font-size: 12px;">${ded ? `₹${ded.amount.toFixed(2)}` : ''}</td>
      </tr>
    `;
  }

  let otherEarnRowsHTML = '';
  if (otherEarnings.length > 0) {
    otherEarnings.forEach(item => {
      otherEarnRowsHTML += `
        <tr>
          <td style="padding: 8px; border-right: 1px solid #000; word-wrap: break-word; font-size: 12px;">${item.label}</td>
          <td style="padding: 8px; text-align: right; border-right: 1px solid #000; font-size: 12px;">₹${item.amount.toFixed(2)}</td>
          <td style="padding: 8px; text-align: right; border-right: 1px solid #000; font-size: 12px;">₹${item.amount.toFixed(2)}</td>
          <td colspan="3" style="border-right: none;"></td>
        </tr>
      `;
    });
  }

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Payslip - ${employee.name}</title>
        <style>
          @page { size: A4; margin: 10mm; }
          * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; background: white; color: #333; }
          .payslip-container { max-width: 780px; margin: 0 auto; border: 1px solid #000; padding: 20px; }
          .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #000; padding-bottom: 15px; margin-bottom: 10px; }
          .header-logo { width: 140px; flex-shrink: 0; }
          .header-logo img { height: 45px; max-width: 100%; object-fit: contain; }
          .header-company { flex: 1; text-align: center; padding: 0 10px; }
          .header-company h2 { font-size: 18px; margin-bottom: 4px; color: #000; font-weight: bold; }
          .header-company p { font-size: 10px; color: #555; line-height: 1.4; }
          .header-spacer { width: 140px; flex-shrink: 0; }
          .payslip-title { text-align: center; font-size: 16px; font-weight: bold; padding: 10px 0; border: 1px solid #000; margin-bottom: 20px; background: #26204A !important; color: #ffffff; }
          .summary-container { display: flex; border: 1px solid #000; margin-bottom: 20px; }
          .summary-left { width: 60%; padding: 15px; border-right: 1px solid #000; }
          .summary-right { width: 40%; padding: 15px; text-align: center; display: flex; flex-direction: column; justify-content: center; }
          .summary-left table { width: 100%; border-collapse: collapse; font-size: 13px; }
          .summary-left td { padding: 6px 0; }
          .summary-left td.label { font-weight: bold; color: #333; width: 40%; }
          .net-pay-title { font-size: 14px; font-weight: bold; margin-bottom: 5px; }
          .net-pay-amount { font-size: 28px; font-weight: 900; color: #000; margin-bottom: 5px; }
          .net-pay-days { font-size: 11px; color: #555; }
          .table-title { background: #26204A !important; color: #ffffff; font-weight: bold; text-align: center; padding: 8px; font-size: 13px; letter-spacing: 1px; border: 1px solid #000; border-bottom: none; }
          .salary-table { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #000; table-layout: fixed; }
          .salary-table th { background: #f8f9fa !important; padding: 8px; border: 1px solid #000; text-align: left; font-weight: bold; }
          .salary-table th.right { text-align: right; }
          .salary-table td { border: 1px solid #000; }
          .salary-table tr.total-row td { font-weight: bold; background: #f8f9fa !important; }
          .net-pay-summary { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 15px; border: 1px solid #000; }
          .net-pay-summary td { padding: 10px; border: 1px solid #000; }
          .net-pay-summary td.label { font-weight: bold; text-align: left; width: 50%; }
          .net-pay-summary td.amount { text-align: right; font-weight: bold; width: 50%; }
          .net-pay-highlight { background: #f0f0f0 !important; padding: 10px; border-radius: 5px; margin-top: 20px; text-align: center; font-size: 13px; font-weight: bold; }
          .footer-wrapper { margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end; }
          .footer-note-wrapper { flex: 1; font-size: 11px; color: #555; padding-bottom: 10px; }
          .stamp-box { text-align: center; margin-left: auto; }
          .stamp-box img { height: 70px; opacity: 0.9; margin-bottom: 5px; }
          .stamp-text { font-size: 11px; font-weight: bold; color: #333; }
          .stamp-subtext { font-size: 9px; color: #666; }
        </style>
      </head>
      <body>
        <div class="payslip-container">
          <div class="header">
            <div class="header-logo">${logoBase64 ? `<img src="${logoBase64}" alt="Logo">` : ''}</div>
            <div class="header-company">
              <h2>${templateConfig.companyName}</h2>
              <p>${templateConfig.address}</p>
            </div>
            <div class="header-spacer"></div>
          </div>
          <div class="payslip-title">Payslip for the month of ${monthDisplay}</div>
          <div class="summary-container">
            <div class="summary-left">
              <table>
                <tr><td class="label">Employee Name</td><td>: ${employee.name || '-'}</td></tr>
                <tr><td class="label">Designation</td><td>: ${employeeData.designation || '-'}</td></tr>
                <tr><td class="label">Date of Joining</td><td>: ${employeeData.joiningDate ? new Date(employeeData.joiningDate).toLocaleDateString('en-GB') : '-'}</td></tr>
                <tr><td class="label">Pay Period</td><td>: ${monthDisplay}</td></tr>
              </table>
            </div>
            <div class="summary-right">
              <div class="net-pay-title">Employee Net Pay</div>
              <div class="net-pay-amount">₹${finalCalculatedNetPay.toFixed(2)}</div>
              <div class="net-pay-days">Paid Days : ${totalPaidDays.toFixed(1)} | LOP Days : ${lopDays.toFixed(1)}</div>
            </div>
          </div>
          <div class="table-title">EARNINGS & DEDUCTIONS</div>
          <table class="salary-table">
            <thead>
              <tr>
                <th style="width: 22%;">EARNINGS</th>
                <th style="width: 14%;" class="right">AMOUNT</th>
                <th style="width: 14%;" class="right">YTD</th>
                <th style="width: 22%;">DEDUCTIONS</th>
                <th style="width: 14%;" class="right">AMOUNT</th>
                <th style="width: 14%;" class="right">YTD</th>
              </tr>
            </thead>
            <tbody>
              ${earnRowsHTML}
              ${otherEarnRowsHTML}
              <tr class="total-row">
                <td>Gross Earnings</td>
                <td class="right">₹${grossEarnings.toFixed(2)}</td>
                <td class="right">₹${grossEarnings.toFixed(2)}</td>
                <td>Total Deductions</td>
                <td class="right">₹${totalDeductionsAmt.toFixed(2)}</td>
                <td class="right">₹${totalDeductionsAmt.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
          <div class="table-title" style="margin-top: 15px;">NET PAY</div>
          <table class="net-pay-summary">
            <tr><td class="label">Gross Earnings</td><td class="amount">₹${totalEarningsAmt.toFixed(2)}</td></tr>
            <tr><td class="label">Total Deductions</td><td class="amount">₹${totalDeductionsAmt.toFixed(2)}</td></tr>
            <tr style="background: #f8f9fa !important; font-size: 14px;">
              <td class="label" style="font-size: 14px;">Total Net Payable</td>
              <td class="amount" style="font-size: 16px; color: #000;">₹${finalCalculatedNetPay.toFixed(2)}</td>
            </tr>
          </table>
          <div class="net-pay-highlight">
            Total Net Payable ₹${finalCalculatedNetPay.toFixed(2)} (${numberToWords(finalCalculatedNetPay)})
          </div>
          <div class="footer-wrapper">
            <div class="footer-note-wrapper"></div>
            <div class="stamp-box">
              ${stampBase64 ? `<img src="${stampBase64}" alt="Company Stamp">` : ''}
              <div class="stamp-text">Authorized Signatory</div>
              <div class="stamp-subtext">${templateConfig.companyName}</div>
            </div>
          </div>
        </div>
      </body>
    </html>
  `;
};

module.exports = { generateInvoiceHTML };