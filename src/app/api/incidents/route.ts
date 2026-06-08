import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth-session';
import { TenantManager } from '@/lib/db-tenant';

export async function GET(req: NextRequest) {
  const session = await getAuthSession(req);

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const tenantDb = new TenantManager(session.organization.id);
  const incidents = await tenantDb.getIncidents();

  return NextResponse.json(incidents);
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession(req);

  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const tenantDb = new TenantManager(session.organization.id);
    
    const incident = await tenantDb.createIncident({
      baggageId: body.baggageId,
      airportId: body.airportId,
      type: body.type,
      description: body.description
    });

    return NextResponse.json(incident, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
