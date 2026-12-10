import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { getAuthUser } from '@/lib/auth';
import { sanitize, isValidPhone, calculateCartTotal } from '@/lib/security';
import { OFFLINE_MARKER, OFFLINE_METHODS, isOfflineOrder } from '@/lib/offlineOrders';

type CartItem = { productId: string; packSize: string; count: number };

const VALID_STATUSES = ['pending', 'verified', 'confirmed', 'shipped', 'delivered', 'cancelled'];

// Validates the offline-order form and turns it into order columns.
// `existingItems` are the lines already on the order being edited: they stay
// valid even if that product or pack size has since been removed from the shop.
async function buildOrderData(body: Record<string, any>, existingItems: CartItem[] = []) {
  const {
    name, phone, city, address, pincode, notes,
    items, deliveryCharge, isKarnataka,
    paymentMethod, status, totalAmountOverride,
  } = body;

  const cleanName = sanitize(name || '');
  const cleanPhone = sanitize(phone || '');
  const cleanCity = sanitize(city || '');
  const cleanAddress = sanitize(address || '');
  const cleanPincode = sanitize(pincode || '');
  const cleanNotes = sanitize(notes || '');

  if (!cleanName || cleanName.length < 2) return { error: 'Valid name required' };
  if (!isValidPhone(cleanPhone)) return { error: 'Valid phone required' };
  if (!cleanCity || cleanCity.length < 2) return { error: 'City required' };
  if (!cleanAddress || cleanAddress.length < 2) return { error: 'Address required' };
  if (!Array.isArray(items) || items.length === 0) return { error: 'Select at least one valid product' };

  const dbProducts = await prisma.product.findMany();
  const priceMap: Record<string, Record<string, number>> = Object.fromEntries(
    dbProducts.map(p => [p.id, p.prices as Record<string, number>])
  );

  // Reject rather than drop bad lines, so an order never silently loses an item
  const allValid = items.every((item: CartItem) =>
    (priceMap[item.productId]?.[item.packSize] !== undefined ||
      existingItems.some(e => e.productId === item.productId && e.packSize === item.packSize)) &&
    Number.isInteger(item.count) && item.count >= 1 && item.count <= 50
  );
  if (!allValid) return { error: 'Check product, size and quantity (1–50) on every row' };

  const cleanItems: CartItem[] = items.map((i: CartItem) => ({
    productId: i.productId, packSize: i.packSize, count: i.count,
  }));

  const cleanDeliveryCharge = Number.isFinite(deliveryCharge) && deliveryCharge >= 0 ? deliveryCharge : 0;
  const computedTotal = calculateCartTotal(cleanItems, priceMap) + cleanDeliveryCharge;
  const totalAmount = Number.isFinite(totalAmountOverride) && totalAmountOverride >= 0 ? totalAmountOverride : computedTotal;

  return {
    data: {
      name: cleanName,
      phone: cleanPhone,
      products: cleanItems,
      quantity: Array.from(new Set(cleanItems.map(i => i.packSize))).join(',') || 'mixed',
      city: cleanCity,
      address: cleanAddress,
      pincode: cleanPincode || null,
      notes: cleanNotes ? `${OFFLINE_MARKER} ${cleanNotes}` : OFFLINE_MARKER,
      paymentMethod: OFFLINE_METHODS.includes(paymentMethod) ? paymentMethod : 'cash',
      totalAmount,
      deliveryCharge: cleanDeliveryCharge,
      isKarnataka: !!isKarnataka,
      count: cleanItems.reduce((s, i) => s + i.count, 0),
      status: VALID_STATUSES.includes(status) ? status : 'confirmed',
    },
  };
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const result = await buildOrderData(await req.json());
    if (!result.data) return NextResponse.json({ error: result.error }, { status: 400 });

    const order = await prisma.order.create({ data: result.data });
    return NextResponse.json({ success: true, orderId: order.id }, { status: 201 });
  } catch (error) {
    console.error('Manual order creation error:', error);
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 });
  }
}

// PUT - edit an existing offline order. Online orders are refused: their
// contents and total must keep matching what the customer actually paid.
export async function PUT(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  try {
    const body = await req.json();
    if (typeof body.id !== 'string' || !body.id || body.id.length > 30) {
      return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });
    }

    const existing = await prisma.order.findUnique({ where: { id: body.id } });
    if (!existing || existing.deleted) return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    if (!isOfflineOrder(existing)) {
      return NextResponse.json({ error: 'Only offline orders can be edited' }, { status: 400 });
    }

    const existingItems = Array.isArray(existing.products) ? existing.products as unknown as CartItem[] : [];
    const result = await buildOrderData(body, existingItems);
    if (!result.data) return NextResponse.json({ error: result.error }, { status: 400 });

    const order = await prisma.order.update({ where: { id: body.id }, data: result.data });
    return NextResponse.json(order);
  } catch (error) {
    console.error('Manual order update error:', error);
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 });
  }
}
