#!/usr/bin/env node
'use strict';

/**
 * Standalone journal entry validator.
 *
 * Usage:
 *   node validate-journal.js entry.json
 *   node validate-journal.js - < entry.json
 *
 * Exit code 0 = valid, 1 = invalid or unreadable input.
 */

const fs = require('fs');

const SCALE = 10000; // 4 decimal places
const MAX_DECIMALS = 4;

function usage(exitCode) {
  console.log('Usage: node validate-journal.js <entry.json>');
  console.log('       node validate-journal.js - < entry.json');
  console.log('');
  console.log('Validates double-entry balance, line shape, and amount precision.');
  process.exit(exitCode);
}

function readInput() {
  const arg = process.argv[2];
  if (!arg || arg === '--help' || arg === '-h') usage(arg ? 0 : 1);
  try {
    if (arg === '-') return fs.readFileSync(0, 'utf8');
    return fs.readFileSync(arg, 'utf8');
  } catch (err) {
    console.error('✗ Cannot read input:', err.message);
    process.exit(1);
  }
}

function parseAmount(value, label, errors) {
  if (value === undefined || value === null || value === '') return 0;

  if (typeof value !== 'number' && typeof value !== 'string') {
    errors.push(`${label}: amount must be a number or numeric string`);
    return 0;
  }

  const raw = String(value).trim();
  if (!/^\d+(\.\d+)?$/.test(raw)) {
    errors.push(`${label}: invalid amount "${raw}" (use a plain non-negative decimal)`);
    return 0;
  }

  const decimals = raw.includes('.') ? raw.split('.')[1].length : 0;
  if (decimals > MAX_DECIMALS) {
    errors.push(`${label}: ${decimals} decimal places (maximum ${MAX_DECIMALS})`);
  }

  const amount = Number(raw);
  if (!Number.isFinite(amount)) {
    errors.push(`${label}: amount is not finite`);
    return 0;
  }
  if (amount < 0) {
    errors.push(`${label}: amount must not be negative`);
    return 0;
  }
  return amount;
}

function main() {
  const raw = readInput();
  let entry;

  try {
    entry = JSON.parse(raw);
  } catch (err) {
    console.error('✗ Invalid JSON:', err.message);
    process.exit(1);
  }

  const errors = [];
  const warnings = [];

  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    console.error('✗ Entry must be a JSON object');
    process.exit(1);
  }

  if (!entry.entry_no || String(entry.entry_no).trim() === '') {
    errors.push('entry_no is required');
  }

  if (!entry.entry_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(entry.entry_date))) {
    errors.push('entry_date is required in YYYY-MM-DD format');
  }

  if (!entry.description || String(entry.description).trim() === '') {
    errors.push('description is required');
  }

  if (!entry.source_type || entry.source_id === undefined || entry.source_id === null || entry.source_id === '') {
    warnings.push('source_type/source_id missing (required for automatic entries)');
  }

  if (!Array.isArray(entry.lines) || entry.lines.length < 2) {
    errors.push('lines must be an array with at least two lines');
  }

  let totalDebit = 0;
  let totalCredit = 0;

  if (Array.isArray(entry.lines)) {
    entry.lines.forEach((line, index) => {
      const label = `lines[${index}]`;
      if (!line || typeof line !== 'object' || Array.isArray(line)) {
        errors.push(`${label}: must be an object`);
        return;
      }

      if (!line.account || String(line.account).trim() === '') {
        errors.push(`${label}: account is required`);
      } else if (!/^\d{3,10}$/.test(String(line.account).trim())) {
        warnings.push(`${label}: account "${line.account}" is not a 3-10 digit code`);
      }

      const debit = parseAmount(line.debit, `${label}.debit`, errors);
      const credit = parseAmount(line.credit, `${label}.credit`, errors);

      if (debit > 0 && credit > 0) {
        errors.push(`${label}: a line cannot have both debit and credit`);
      }
      if (debit === 0 && credit === 0) {
        errors.push(`${label}: a line must have either debit or credit greater than zero`);
      }

      totalDebit += debit;
      totalCredit += credit;
    });
  }

  const debitMinor = Math.round(totalDebit * SCALE);
  const creditMinor = Math.round(totalCredit * SCALE);

  if (debitMinor !== creditMinor) {
    const diff = (debitMinor - creditMinor) / SCALE;
    errors.push(
      `entry is not balanced: debit ${totalDebit.toFixed(4)} vs credit ${totalCredit.toFixed(4)} (difference ${diff.toFixed(4)})`
    );
  }

  if (debitMinor === 0) {
    errors.push('entry total must be greater than zero');
  }

  if (errors.length > 0) {
    console.error('✗ Journal entry is invalid');
    errors.forEach((message, index) => console.error(`  ${index + 1}. ${message}`));
    if (warnings.length > 0) {
      console.error('Warnings:');
      warnings.forEach((message) => console.error(`  - ${message}`));
    }
    process.exit(1);
  }

  console.log('✓ Journal entry is valid');
  console.log(`  entry_no:     ${entry.entry_no}`);
  console.log(`  entry_date:   ${entry.entry_date}`);
  console.log(`  lines:        ${entry.lines.length}`);
  console.log(`  total debit:  ${totalDebit.toFixed(4)}`);
  console.log(`  total credit: ${totalCredit.toFixed(4)}`);
  if (warnings.length > 0) {
    console.log('Warnings:');
    warnings.forEach((message) => console.log(`  - ${message}`));
  }
}

main();
