import { Injectable } from '@angular/core';

const LOCKED_STATUSES = new Set([
  'CANCELLED',
  'CANCELED',
  'EXPIRED',
  'REJECTED',
  'FILLED',
  'FULLY FILLED',
  'EXECUTED',
  'FULLY EXECUTED',
  'SETTLED'
]);

@Injectable({ providedIn: 'root' })
export class OrderPermissionService {
  canModify(status: string): boolean {
    return !LOCKED_STATUSES.has(normalize(status));
  }

  canCancel(status: string): boolean {
    return !LOCKED_STATUSES.has(normalize(status));
  }
}

function normalize(status: string): string {
  return status.trim().toUpperCase().replace(/\s+/g, ' ');
}
