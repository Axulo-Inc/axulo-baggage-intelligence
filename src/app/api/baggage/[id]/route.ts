import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth-session';
import { TenantManager } from '@/lib/db-tenant';

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await getAuthSession(req);

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const tenantDb = new TenantManager(session.organization.id);
  const baggage = await tenantDb.getBaggage(params.id);

  if (!baggage) {
    return NextResponse.json({ error: 'Baggage not found' }, { status: 404 });
  }

  return NextResponse.json(baggage);
}
