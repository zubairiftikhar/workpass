#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/01e8393304575ef68e952cc7b685f0264f7fec87e951938a36868b4cecf68008/contract';
import endContract from '../../snapshots/01e8393304575ef68e952cc7b685f0264f7fec87e951938a36868b4cecf68008/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/463fbf0bf0e2ad71ba5013cefff17dc0c4919d7c77f78a456609f02c570ae434/contract';
import startContract from '../../snapshots/463fbf0bf0e2ad71ba5013cefff17dc0c4919d7c77f78a456609f02c570ae434/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations(): any {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Permit',
        column: col('contractSummary', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'Permit',
        column: col('workLocations', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
