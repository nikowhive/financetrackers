import type { DatasetSnapshot } from './types.ts';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatMonth(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function formatDate(year: number, monthIndex: number, day: number): string {
  const safeMax = new Date(year, monthIndex + 1, 0).getDate();
  const safeDay = Math.min(Math.max(1, day), safeMax);
  return `${year}-${pad2(monthIndex + 1)}-${pad2(safeDay)}`;
}

function deterministicId(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  const p = prefix.replace(/[^a-f0-9]/gi, '0').slice(0, 8).padEnd(8, '0').toLowerCase();
  return `${p}-0000-4000-8000-${hex}`;
}

export function createStarterWorkspaceData(
  ownerId: string,
  ownerEmail: string,
  ownerName: string,
  deviceId: string
): DatasetSnapshot {
  const now = new Date();
  const nowIso = now.toISOString();

  const currYear = now.getFullYear();
  const currMonth = now.getMonth();
  const prevDate = new Date(currYear, currMonth - 1, 1);
  const prevYear = prevDate.getFullYear();
  const prevMonth = prevDate.getMonth();

  const prevMonthStr = formatMonth(prevDate);
  const currMonthStr = formatMonth(now);

  const twoMonthsAgoDate = new Date(currYear, currMonth - 2, 1);
  const twoMonthsAgoStr = formatMonth(twoMonthsAgoDate);
  const twoMonthsAgoIso = new Date(twoMonthsAgoDate.getFullYear(), twoMonthsAgoDate.getMonth() + 1, 2).toISOString();

  const base = {
    is_deleted: false,
    created_at: twoMonthsAgoIso,
    updated_at: nowIso,
    updated_by_device_id: deviceId,
  };

  // Entities (100% dynamic examples, no hardcoded Walkers Hive)
  const eStudio = deterministicId('e1000001', 1);
  const eRoasters = deterministicId('e2000002', 2);
  const ePersonal = deterministicId('e3000003', 3);

  const entities = [
    {
      ...base,
      id: eStudio,
      name: 'Northwind Studio',
      type: 'business' as const,
      currency: 'USD',
      fiscal_start_day: 1,
      color_accent: '#0F624D',
      description: 'Design & software consulting practice',
    },
    {
      ...base,
      id: eRoasters,
      name: 'Harbor Roasters',
      type: 'business' as const,
      currency: 'USD',
      fiscal_start_day: 1,
      color_accent: '#1D4ED8',
      description: 'Small-batch coffee wholesale and bar',
    },
    {
      ...base,
      id: ePersonal,
      name: 'Personal Account',
      type: 'personal' as const,
      currency: 'USD',
      fiscal_start_day: 1,
      color_accent: '#475467',
      description: 'Household banking and everyday spending',
    },
  ];

  const entity_members = [
    {
      ...base,
      id: deterministicId('a0000001', 1),
      entity_id: eStudio,
      user_id: ownerId,
      email: ownerEmail,
      name: ownerName,
      role: 'owner' as const,
      status: 'active' as const,
    },
    {
      ...base,
      id: deterministicId('a0000002', 2),
      entity_id: eStudio,
      user_id: null,
      email: 'finance@northwind.example',
      name: 'Elena Brooks',
      role: 'accountant' as const,
      status: 'active' as const,
    },
    {
      ...base,
      id: deterministicId('a0000003', 3),
      entity_id: eRoasters,
      user_id: ownerId,
      email: ownerEmail,
      name: ownerName,
      role: 'owner' as const,
      status: 'active' as const,
    },
    {
      ...base,
      id: deterministicId('a0000004', 4),
      entity_id: ePersonal,
      user_id: ownerId,
      email: ownerEmail,
      name: ownerName,
      role: 'owner' as const,
      status: 'active' as const,
    },
  ];

  // Accounts
  const accStudioCheck = deterministicId('ac100001', 1);
  const accStudioReserve = deterministicId('ac100002', 2);
  const accStudioCash = deterministicId('ac100003', 3);

  const accRoastCheck = deterministicId('ac200001', 4);
  const accRoastRegister = deterministicId('ac200002', 5);
  const accRoastCard = deterministicId('ac200003', 6);

  const accPersCheck = deterministicId('ac300001', 7);
  const accPersCard = deterministicId('ac300002', 8);

  const accounts = [
    { ...base, id: accStudioCheck, entity_id: eStudio, name: 'Operating Checking', type: 'bank' as const, opening_balance: 24500, currency: 'USD', last_four: '4821' },
    { ...base, id: accStudioReserve, entity_id: eStudio, name: 'Tax Reserve Savings', type: 'bank' as const, opening_balance: 18200, currency: 'USD', last_four: '9104' },
    { ...base, id: accStudioCash, entity_id: eStudio, name: 'Studio Petty Cash', type: 'cash' as const, opening_balance: 650, currency: 'USD', last_four: '' },

    { ...base, id: accRoastCheck, entity_id: eRoasters, name: 'Business Checking', type: 'bank' as const, opening_balance: 15800, currency: 'USD', last_four: '3318' },
    { ...base, id: accRoastRegister, entity_id: eRoasters, name: 'Counter Cash Drawer', type: 'cash' as const, opening_balance: 1200, currency: 'USD', last_four: '' },
    { ...base, id: accRoastCard, entity_id: eRoasters, name: 'Roastery Card', type: 'card' as const, opening_balance: -840, currency: 'USD', last_four: '7742' },

    { ...base, id: accPersCheck, entity_id: ePersonal, name: 'Personal Checking', type: 'bank' as const, opening_balance: 6400, currency: 'USD', last_four: '5510' },
    { ...base, id: accPersCard, entity_id: ePersonal, name: 'Everyday Card', type: 'card' as const, opening_balance: -420, currency: 'USD', last_four: '2089' },
  ];

  // Categories (with parent/sub-categories and payroll flags)
  const catSRetainer = deterministicId('ca100001', 1);
  const catSProject = deterministicId('ca100002', 2);
  const catSPayroll = deterministicId('ca100003', 3);
  const catSPayrollSal = deterministicId('ca100004', 4);
  const catSPayrollCon = deterministicId('ca100005', 5);
  const catSSoftware = deterministicId('ca100006', 6);
  const catSCloud = deterministicId('ca100007', 7);
  const catSRent = deterministicId('ca100008', 8);

  const catRWholesale = deterministicId('ca200001', 9);
  const catRCafe = deterministicId('ca200002', 10);
  const catRBeans = deterministicId('ca200003', 11);
  const catRPack = deterministicId('ca200004', 12);
  const catRPayroll = deterministicId('ca200005', 13);
  const catRBarista = deterministicId('ca200006', 14);
  const catRUtil = deterministicId('ca200007', 15);

  const catPSalary = deterministicId('ca300001', 16);
  const catPGroceries = deterministicId('ca300002', 17);
  const catPHousing = deterministicId('ca300003', 18);
  const catPDining = deterministicId('ca300004', 19);
  const catPTransport = deterministicId('ca300005', 20);

  const categories = [
    // Northwind Studio
    { ...base, id: catSRetainer, entity_id: eStudio, name: 'Client Retainers', parent_id: null, direction: 'in' as const, is_payroll: false },
    { ...base, id: catSProject, entity_id: eStudio, name: 'Project Fees', parent_id: null, direction: 'in' as const, is_payroll: false },
    { ...base, id: catSPayroll, entity_id: eStudio, name: 'Payroll', parent_id: null, direction: 'out' as const, is_payroll: true },
    { ...base, id: catSPayrollSal, entity_id: eStudio, name: 'Full-Time Salaries', parent_id: catSPayroll, direction: 'out' as const, is_payroll: true },
    { ...base, id: catSPayrollCon, entity_id: eStudio, name: 'Contractors', parent_id: catSPayroll, direction: 'out' as const, is_payroll: true },
    { ...base, id: catSSoftware, entity_id: eStudio, name: 'Software & Tools', parent_id: null, direction: 'out' as const, is_payroll: false },
    { ...base, id: catSCloud, entity_id: eStudio, name: 'Cloud Hosting', parent_id: catSSoftware, direction: 'out' as const, is_payroll: false },
    { ...base, id: catSRent, entity_id: eStudio, name: 'Studio Rent', parent_id: null, direction: 'out' as const, is_payroll: false },

    // Harbor Roasters
    { ...base, id: catRWholesale, entity_id: eRoasters, name: 'Wholesale Orders', parent_id: null, direction: 'in' as const, is_payroll: false },
    { ...base, id: catRCafe, entity_id: eRoasters, name: 'Retail Bar Sales', parent_id: null, direction: 'in' as const, is_payroll: false },
    { ...base, id: catRBeans, entity_id: eRoasters, name: 'Green Coffee', parent_id: null, direction: 'out' as const, is_payroll: false },
    { ...base, id: catRPack, entity_id: eRoasters, name: 'Packaging & Bags', parent_id: catRBeans, direction: 'out' as const, is_payroll: false },
    { ...base, id: catRPayroll, entity_id: eRoasters, name: 'Payroll', parent_id: null, direction: 'out' as const, is_payroll: true },
    { ...base, id: catRBarista, entity_id: eRoasters, name: 'Barista Shifts', parent_id: catRPayroll, direction: 'out' as const, is_payroll: true },
    { ...base, id: catRUtil, entity_id: eRoasters, name: 'Utilities & Gas', parent_id: null, direction: 'out' as const, is_payroll: false },

    // Personal
    { ...base, id: catPSalary, entity_id: ePersonal, name: 'Owner Draw', parent_id: null, direction: 'in' as const, is_payroll: false },
    { ...base, id: catPGroceries, entity_id: ePersonal, name: 'Groceries', parent_id: null, direction: 'out' as const, is_payroll: false },
    { ...base, id: catPHousing, entity_id: ePersonal, name: 'Housing', parent_id: null, direction: 'out' as const, is_payroll: false },
    { ...base, id: catPDining, entity_id: ePersonal, name: 'Dining & Coffee', parent_id: null, direction: 'out' as const, is_payroll: false },
    { ...base, id: catPTransport, entity_id: ePersonal, name: 'Transit & Fuel', parent_id: null, direction: 'out' as const, is_payroll: false },
  ];

  // Employees
  const empMaya = deterministicId('e9100001', 1);
  const empDavid = deterministicId('e9100002', 2);
  const empPriya = deterministicId('e9100003', 3);

  const empLiam = deterministicId('e9200001', 4);
  const empSofia = deterministicId('e9200002', 5);
  const empNoah = deterministicId('e9200003', 6);

  const employees = [
    { ...base, id: empMaya, entity_id: eStudio, name: 'Maya Lin', role: 'Lead Designer', pay_schedule: 'monthly' as const, base_rate: 4800, default_account_id: accStudioCheck, is_active: true },
    { ...base, id: empDavid, entity_id: eStudio, name: 'David Morales', role: 'Frontend Engineer', pay_schedule: 'monthly' as const, base_rate: 5200, default_account_id: accStudioCheck, is_active: true },
    { ...base, id: empPriya, entity_id: eStudio, name: 'Priya Nair', role: 'Brand Strategist', pay_schedule: 'biweekly' as const, base_rate: 1650, default_account_id: accStudioCheck, is_active: true },

    { ...base, id: empLiam, entity_id: eRoasters, name: 'Liam O’Connor', role: 'Head Roaster', pay_schedule: 'biweekly' as const, base_rate: 2100, default_account_id: accRoastCheck, is_active: true },
    { ...base, id: empSofia, entity_id: eRoasters, name: 'Sofia Chen', role: 'Cafe Manager', pay_schedule: 'biweekly' as const, base_rate: 1850, default_account_id: accRoastCheck, is_active: true },
    { ...base, id: empNoah, entity_id: eRoasters, name: 'Noah Patel', role: 'Barista', pay_schedule: 'weekly' as const, base_rate: 680, default_account_id: accRoastCheck, is_active: true },
  ];

  // Transactions (previous month + current month)
  let txIdx = 1;
  const tx = (
    entity_id: string,
    account_id: string,
    category_id: string,
    subcategory_id: string | null,
    employee_id: string | null,
    direction: 'in' | 'out',
    amount: number,
    occurred_on: string,
    note: string
  ) => ({
    ...base,
    id: deterministicId('f1000000', txIdx++),
    entity_id,
    account_id,
    category_id,
    subcategory_id,
    employee_id,
    direction,
    amount,
    occurred_on,
    note,
    month_close_id: null as string | null,
  });

  // Payroll linked tx IDs
  const txMayaPrev = tx(eStudio, accStudioCheck, catSPayroll, catSPayrollSal, empMaya, 'out', 4800, formatDate(prevYear, prevMonth, 28), `Salary · ${prevMonthStr}`);
  const txDavidPrev = tx(eStudio, accStudioCheck, catSPayroll, catSPayrollSal, empDavid, 'out', 5200, formatDate(prevYear, prevMonth, 28), `Salary · ${prevMonthStr}`);
  const txMayaCurr = tx(eStudio, accStudioCheck, catSPayroll, catSPayrollSal, empMaya, 'out', 4800, formatDate(currYear, currMonth, 25), `Salary · ${currMonthStr}`);
  const txPriyaCurr = tx(eStudio, accStudioCheck, catSPayroll, catSPayrollCon, empPriya, 'out', 1650, formatDate(currYear, currMonth, 15), 'Brand discovery sprint');

  const txLiamPrev = tx(eRoasters, accRoastCheck, catRPayroll, catRBarista, empLiam, 'out', 2100, formatDate(prevYear, prevMonth, 26), `Payroll · ${prevMonthStr}`);
  const txSofiaCurr = tx(eRoasters, accRoastCheck, catRPayroll, catRBarista, empSofia, 'out', 1850, formatDate(currYear, currMonth, 14), 'Mid-month shift payout');
  const txNoahCurr = tx(eRoasters, accRoastCheck, catRPayroll, catRBarista, empNoah, 'out', 680, formatDate(currYear, currMonth, 21), 'Weekly bar shifts');

  const transactions = [
    // Northwind Studio — previous month
    tx(eStudio, accStudioCheck, catSRetainer, null, null, 'in', 14500, formatDate(prevYear, prevMonth, 5), 'Meridian Health retainer'),
    tx(eStudio, accStudioCheck, catSProject, null, null, 'in', 6800, formatDate(prevYear, prevMonth, 19), 'Cedar Analytics design system'),
    tx(eStudio, accStudioCheck, catSRent, null, null, 'out', 2400, formatDate(prevYear, prevMonth, 2), 'Loft studio lease'),
    tx(eStudio, accStudioCheck, catSSoftware, catSCloud, null, 'out', 420, formatDate(prevYear, prevMonth, 11), 'Hosting & staging servers'),
    txMayaPrev,
    txDavidPrev,

    // Northwind Studio — current month
    tx(eStudio, accStudioCheck, catSRetainer, null, null, 'in', 14500, formatDate(currYear, currMonth, 4), 'Meridian Health retainer'),
    tx(eStudio, accStudioCheck, catSProject, null, null, 'in', 9200, formatDate(currYear, currMonth, 18), 'Fieldwork mobile app phase 2'),
    tx(eStudio, accStudioCheck, catSRent, null, null, 'out', 2400, formatDate(currYear, currMonth, 2), 'Loft studio lease'),
    tx(eStudio, accStudioCheck, catSSoftware, catSCloud, null, 'out', 385, formatDate(currYear, currMonth, 9), 'Cloud infrastructure'),
    tx(eStudio, accStudioCash, catSSoftware, null, null, 'out', 112, formatDate(currYear, currMonth, 12), 'Studio supplies & notebooks'),
    txPriyaCurr,
    txMayaCurr,

    // Harbor Roasters — previous month
    tx(eRoasters, accRoastCheck, catRWholesale, null, null, 'in', 8950, formatDate(prevYear, prevMonth, 8), 'Bayside grocers wholesale order'),
    tx(eRoasters, accRoastRegister, catRCafe, null, null, 'in', 4120, formatDate(prevYear, prevMonth, 20), 'Counter retail batch deposit'),
    tx(eRoasters, accRoastCheck, catRBeans, null, null, 'out', 3800, formatDate(prevYear, prevMonth, 6), 'Colombia Huila green lot'),
    tx(eRoasters, accRoastCard, catRBeans, catRPack, null, 'out', 640, formatDate(prevYear, prevMonth, 14), '12oz kraft valve bags'),
    txLiamPrev,

    // Harbor Roasters — current month
    tx(eRoasters, accRoastCheck, catRWholesale, null, null, 'in', 9640, formatDate(currYear, currMonth, 7), 'Quarterly cafe accounts'),
    tx(eRoasters, accRoastRegister, catRCafe, null, null, 'in', 4880, formatDate(currYear, currMonth, 22), 'Retail espresso & bags'),
    tx(eRoasters, accRoastCheck, catRBeans, null, null, 'out', 4250, formatDate(currYear, currMonth, 10), 'Ethiopia Washed pallet'),
    tx(eRoasters, accRoastCheck, catRUtil, null, null, 'out', 590, formatDate(currYear, currMonth, 16), 'Roaster natural gas & electric'),
    tx(eRoasters, accRoastCard, catRBeans, catRPack, null, 'out', 410, formatDate(currYear, currMonth, 19), 'Thermal shipping labels'),
    txSofiaCurr,
    txNoahCurr,

    // Personal — previous month & current month
    tx(ePersonal, accPersCheck, catPSalary, null, null, 'in', 6200, formatDate(prevYear, prevMonth, 28), 'Monthly owner draw'),
    tx(ePersonal, accPersCheck, catPHousing, null, null, 'out', 2150, formatDate(prevYear, prevMonth, 1), 'Apartment rent'),
    tx(ePersonal, accPersCard, catPGroceries, null, null, 'out', 485, formatDate(prevYear, prevMonth, 15), 'Market & pantry'),

    tx(ePersonal, accPersCheck, catPSalary, null, null, 'in', 6200, formatDate(currYear, currMonth, 24), 'Monthly owner draw'),
    tx(ePersonal, accPersCheck, catPHousing, null, null, 'out', 2150, formatDate(currYear, currMonth, 1), 'Apartment rent'),
    tx(ePersonal, accPersCard, catPGroceries, null, null, 'out', 530, formatDate(currYear, currMonth, 11), 'Fresh Market groceries'),
    tx(ePersonal, accPersCard, catPDining, null, null, 'out', 164, formatDate(currYear, currMonth, 17), 'Dinner with friends'),
    tx(ePersonal, accPersCard, catPTransport, null, null, 'out', 92, formatDate(currYear, currMonth, 20), 'Fuel & bridge toll'),
  ];

  const transfers = [
    {
      ...base,
      id: deterministicId('d1000001', 1),
      entity_id: eStudio,
      from_account_id: accStudioCheck,
      to_account_id: accStudioReserve,
      amount: 3500,
      occurred_on: formatDate(currYear, currMonth, 6),
      note: 'Quarterly tax set-aside',
    },
    {
      ...base,
      id: deterministicId('d1000002', 2),
      entity_id: eRoasters,
      from_account_id: accRoastRegister,
      to_account_id: accRoastCheck,
      amount: 3000,
      occurred_on: formatDate(currYear, currMonth, 23),
      note: 'Cash drawer bank deposit',
    },
  ];

  const runStudioPrev = deterministicId('b1000001', 1);
  const runRoastCurr = deterministicId('b2000001', 2);

  const payroll_runs = [
    {
      ...base,
      id: runStudioPrev,
      entity_id: eStudio,
      period_month: prevMonthStr,
      status: 'paid' as const,
      total_amount: 10000,
      paid_at: formatDate(prevYear, prevMonth, 28),
      note: `${prevMonthStr} studio payroll`,
    },
    {
      ...base,
      id: runRoastCurr,
      entity_id: eRoasters,
      period_month: currMonthStr,
      status: 'draft' as const,
      total_amount: 2530,
      paid_at: null,
      note: `${currMonthStr} roastery shifts`,
    },
  ];

  const payroll_payments = [
    { ...base, id: deterministicId('c1000001', 1), entity_id: eStudio, payroll_run_id: runStudioPrev, employee_id: empMaya, account_id: accStudioCheck, transaction_id: txMayaPrev.id, amount: 4800, paid_on: txMayaPrev.occurred_on, note: txMayaPrev.note },
    { ...base, id: deterministicId('c1000002', 2), entity_id: eStudio, payroll_run_id: runStudioPrev, employee_id: empDavid, account_id: accStudioCheck, transaction_id: txDavidPrev.id, amount: 5200, paid_on: txDavidPrev.occurred_on, note: txDavidPrev.note },
    { ...base, id: deterministicId('c1000003', 3), entity_id: eStudio, payroll_run_id: null, employee_id: empMaya, account_id: accStudioCheck, transaction_id: txMayaCurr.id, amount: 4800, paid_on: txMayaCurr.occurred_on, note: txMayaCurr.note },
    { ...base, id: deterministicId('c1000004', 4), entity_id: eStudio, payroll_run_id: null, employee_id: empPriya, account_id: accStudioCheck, transaction_id: txPriyaCurr.id, amount: 1650, paid_on: txPriyaCurr.occurred_on, note: txPriyaCurr.note },
    { ...base, id: deterministicId('c2000001', 5), entity_id: eRoasters, payroll_run_id: null, employee_id: empLiam, account_id: accRoastCheck, transaction_id: txLiamPrev.id, amount: 2100, paid_on: txLiamPrev.occurred_on, note: txLiamPrev.note },
    { ...base, id: deterministicId('c2000002', 6), entity_id: eRoasters, payroll_run_id: runRoastCurr, employee_id: empSofia, account_id: accRoastCheck, transaction_id: txSofiaCurr.id, amount: 1850, paid_on: txSofiaCurr.occurred_on, note: txSofiaCurr.note },
    { ...base, id: deterministicId('c2000003', 7), entity_id: eRoasters, payroll_run_id: runRoastCurr, employee_id: empNoah, account_id: accRoastCheck, transaction_id: txNoahCurr.id, amount: 680, paid_on: txNoahCurr.occurred_on, note: txNoahCurr.note },
  ];

  // Close two-months-ago for Northwind Studio so lock state is immediately demonstrable,
  // while leaving previous month OPEN so automatic month-end close prompt appears on the 1st+!
  const month_closes = [
    {
      ...base,
      id: deterministicId('cc100001', 1),
      entity_id: eStudio,
      period_month: twoMonthsAgoStr,
      computed_closing_balance: 43350,
      confirmed_closing_balance: 43350,
      adjustment_amount: 0,
      status: 'closed' as const,
      closed_at: twoMonthsAgoIso,
      note: 'Reconciled against bank statement PDF.',
      reopen_reason: null,
      reopened_at: null,
    },
  ];

  return {
    entities,
    entity_members,
    accounts,
    categories,
    employees,
    transactions,
    transfers,
    payroll_runs,
    payroll_payments,
    month_closes,
  };
}
