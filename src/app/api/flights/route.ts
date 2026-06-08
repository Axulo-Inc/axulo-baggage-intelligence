import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth-session';
import { TenantManager } from '@/lib/db-tenant';

export async function GET(req: NextRequest) {
  const session = await getAuthSession(req);

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const tenantDb = new TenantManager(session.organization.id);
  const flights = await tenantDb.getFlights();

  return NextResponse.json(flights);
}
