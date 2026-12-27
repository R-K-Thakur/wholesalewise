'use server';

import { revalidatePath } from 'next/cache';
import { collection, addDoc, getDocs, doc, updateDoc, deleteDoc, query, orderBy, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getSession } from '@/app/login/actions';
import type { AppAlert, AppAlertType } from '@/lib/types';

const APP_ALERTS_COLLECTION = 'app_alerts';

function mapDocToAlert(docSnap: import('firebase/firestore').QueryDocumentSnapshot): AppAlert {
  const data = docSnap.data();
  const nowISO = new Date().toISOString();
  const validTypes: AppAlertType[] = [
    'product_change_request',
    'sale_edit_request',
    'purchase_price_pending',
    'low_stock',
    'system',
  ];

  return {
    id: docSnap.id,
    type: validTypes.includes(data.type) ? data.type : 'system',
    title: typeof data.title === 'string' ? data.title : 'System Alert',
    message: typeof data.message === 'string' ? data.message : '',
    link: typeof data.link === 'string' && data.link.trim() ? data.link : undefined,
    targetId: typeof data.targetId === 'string' && data.targetId.trim() ? data.targetId : undefined,
    status: data.status === 'resolved' ? 'resolved' : 'open',
    requestedByName: typeof data.requestedByName === 'string' ? data.requestedByName : undefined,
    requestedByEmail: typeof data.requestedByEmail === 'string' ? data.requestedByEmail : undefined,
    createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : (data.createdAt || nowISO),
    resolvedAt: data.resolvedAt?.toDate ? data.resolvedAt.toDate().toISOString() : data.resolvedAt,
  };
}

export async function getAppAlertsAction(): Promise<AppAlert[]> {
  try {
    const q = query(
      collection(db, APP_ALERTS_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map(mapDocToAlert);
  } catch (error) {
    console.error('Error fetching app alerts:', error);
    return [];
  }
}

export interface CreateAppAlertInput {
  type: 'product_change_request' | 'sale_edit_request' | 'system';
  title: string;
  message: string;
  link?: string;
  targetId?: string;
}

export async function createAppAlertAction(
  input: CreateAppAlertInput
): Promise<{ success: boolean; message: string; alert?: AppAlert }> {
  try {
    const session = await getSession();
    if (!session) {
      return { success: false, message: 'Unauthorized: Please log in.' };
    }

    const title = (input.title || '').trim();
    const message = (input.message || '').trim();
    if (!title || !message) {
      return { success: false, message: 'Title and message are required.' };
    }

    const nowISO = new Date().toISOString();
    const alertData: Record<string, any> = {
      type: input.type,
      title,
      message,
      status: 'open',
      requestedByName: session.name,
      requestedByEmail: session.email,
      createdAt: nowISO,
    };
    if (input.link && input.link.trim()) alertData.link = input.link.trim();
    if (input.targetId && input.targetId.trim()) alertData.targetId = input.targetId.trim();

    const ref = await addDoc(collection(db, APP_ALERTS_COLLECTION), alertData);
    revalidatePath('/dashboard');

    return {
      success: true,
      message: input.type === 'system' ? 'Alert posted.' : 'Request sent to owner alerts.',
      alert: {
        id: ref.id,
        type: input.type,
        title,
        message,
        link: alertData.link,
        targetId: alertData.targetId,
        status: 'open',
        requestedByName: session.name,
        requestedByEmail: session.email,
        createdAt: nowISO,
      },
    };
  } catch (error) {
    console.error('Error creating app alert:', error);
    return {
      success: false,
      message: `Failed to send alert: ${error instanceof Error ? error.message : 'Unknown error'}`,
    };
  }
}

export async function resolveAppAlertAction(
  alertId: string
): Promise<{ success: boolean; message: string }> {
  try {
    const session = await getSession();
    if (!session || session.role !== 'owner') {
      return { success: false, message: 'Unauthorized: Only owners can mark alerts done.' };
    }

    await updateDoc(doc(db, APP_ALERTS_COLLECTION, alertId), {
      status: 'resolved',
      resolvedAt: new Date().toISOString(),
    });
    revalidatePath('/dashboard');
    return { success: true, message: 'Alert marked as resolved.' };
  } catch (error) {
    console.error('Error resolving app alert:', error);
    return { success: false, message: 'Failed to resolve alert.' };
  }
}

export async function deleteAppAlertAction(
  alertId: string
): Promise<{ success: boolean; message: string }> {
  try {
    const session = await getSession();
    if (!session || session.role !== 'owner') {
      return { success: false, message: 'Unauthorized: Only owners can delete alerts.' };
    }

    await deleteDoc(doc(db, APP_ALERTS_COLLECTION, alertId));
    revalidatePath('/dashboard');
    return { success: true, message: 'Alert deleted.' };
  } catch (error) {
    console.error('Error deleting app alert:', error);
    return { success: false, message: 'Failed to delete alert.' };
  }
}
