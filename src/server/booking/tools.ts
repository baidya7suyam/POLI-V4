import type { NormalizedInboundMessage } from '../channels/types.ts';
import {
  cancelBookingRecord,
  createBookingRecord,
  getSalonById,
  listBookingsForSalon,
  listServicesForSalon,
  listStaffForSalon,
  rescheduleBookingRecord,
  setConversationHandoff,
} from '../inbox/repository.ts';

/**
 * Channel-agnostic booking tool declarations.
 * Notice: ZERO references to WhatsApp, phone numbers, NPR, or any specific messaging provider.
 * Tools operate strictly on (salon_id, customer_id, channel).
 */
export const BOOKING_TOOL_DEFINITIONS = [
  {
    type: 'function' as const,
    name: 'list_services',
    description:
      'List all active salon services with exact prices in the salon currency and duration in minutes. Always call this before quoting prices.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description: 'Optional category filter: nails, hair, skin, lash_brow, or bridal.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'check_slots',
    description:
      'Check real available appointment time slots for a specific service ID and YYYY-MM-DD date in the salon timezone.',
    parameters: {
      type: 'object',
      properties: {
        serviceId: { type: 'number', description: 'Exact service ID returned by list_services.' },
        dateISO: { type: 'string', description: 'Date in YYYY-MM-DD format.' },
      },
      required: ['serviceId', 'dateISO'],
    },
  },
  {
    type: 'function' as const,
    name: 'create_booking',
    description: 'Create a confirmed appointment for the current customer.',
    parameters: {
      type: 'object',
      properties: {
        serviceId: { type: 'number', description: 'Exact service ID.' },
        startTimeISO: { type: 'string', description: 'Exact ISO-8601 start time returned by check_slots.' },
        staffId: { type: 'number', description: 'Optional staff ID returned by check_slots.' },
        notes: { type: 'string', description: 'Optional guest note.' },
      },
      required: ['serviceId', 'startTimeISO'],
    },
  },
  {
    type: 'function' as const,
    name: 'list_my_bookings',
    description: 'List existing appointments for the current customer in this salon.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    type: 'function' as const,
    name: 'reschedule_booking',
    description: 'Reschedule an existing booking belonging to the current customer.',
    parameters: {
      type: 'object',
      properties: {
        bookingId: { type: 'number', description: 'Exact booking ID from list_my_bookings.' },
        newStartTimeISO: { type: 'string', description: 'New ISO-8601 start time returned by check_slots.' },
      },
      required: ['bookingId', 'newStartTimeISO'],
    },
  },
  {
    type: 'function' as const,
    name: 'cancel_booking',
    description: 'Cancel an existing booking belonging to the current customer.',
    parameters: {
      type: 'object',
      properties: {
        bookingId: { type: 'number', description: 'Exact booking ID from list_my_bookings.' },
        reason: { type: 'string', description: 'Optional cancellation reason.' },
      },
      required: ['bookingId'],
    },
  },
  {
    type: 'function' as const,
    name: 'request_human_handoff',
    description:
      'Pause automated AI replies and hand the conversation off to a human staff member (e.g., custom bridal quotes, complaints, refunds, or explicit request for a human).',
    parameters: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Short summary for the staff member taking over.' },
      },
      required: ['reason'],
    },
  },
];

function buildCandidateSlots(dateISO: string, durationMin: number, openHHMM: string, closeHHMM: string): string[] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO.trim());
  if (!match) return [];
  const [openH, openM] = openHHMM.split(':').map(Number);
  const [closeH, closeM] = closeHHMM.split(':').map(Number);
  const startMinutes = (openH ?? 9) * 60 + (openM ?? 30);
  const endMinutes = (closeH ?? 19) * 60 + (closeM ?? 30);

  const slots: string[] = [];
  for (let m = startMinutes; m + durationMin <= endMinutes; m += 60) {
    const h = Math.floor(m / 60);
    const min = m % 60;
    // Generate clean UTC timestamps anchored to Kathmandu preview offset (+05:45)
    const dt = new Date(`${dateISO}T${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+05:45`);
    if (!Number.isNaN(dt.getTime())) {
      slots.push(dt.toISOString());
    }
  }
  return slots;
}

export async function executeBookingTool(params: {
  message: NormalizedInboundMessage;
  conversationId: number;
  toolName: string;
  args: unknown;
}): Promise<{ output: Record<string, unknown>; handedOff: boolean }> {
  const { message, conversationId, toolName } = params;
  const rawArgs = (params.args && typeof params.args === 'object' ? params.args : {}) as Record<
    string,
    unknown
  >;
  const salon = getSalonById(message.salon_id);
  if (!salon) {
    return { output: { error: `Salon ${message.salon_id} not found.` }, handedOff: false };
  }

  switch (toolName) {
    case 'list_services': {
      const category = typeof rawArgs['category'] === 'string' ? rawArgs['category'] : undefined;
      const services = listServicesForSalon(message.salon_id, category);
      return {
        handedOff: false,
        output: {
          salon: salon.name,
          currency_code: salon.currency_code,
          services: services.map((s) => ({
            id: s.id,
            name: s.name,
            category: s.category,
            price: s.price_amount,
            currency: salon.currency_code,
            duration_min: s.duration_min,
          })),
        },
      };
    }

    case 'check_slots': {
      const serviceId = Number(rawArgs['serviceId']);
      const dateISO = String(rawArgs['dateISO'] || '').trim();
      const service = listServicesForSalon(message.salon_id).find((s) => s.id === serviceId);
      if (!service) {
        return { handedOff: false, output: { error: `Service ID ${serviceId} not found.` } };
      }
      const candidates = buildCandidateSlots(
        dateISO,
        service.duration_min,
        salon.business_hours_open,
        salon.business_hours_close,
      );
      if (candidates.length === 0) {
        return { handedOff: false, output: { error: 'Provide dateISO in YYYY-MM-DD format.' } };
      }
      const staffMembers = listStaffForSalon(message.salon_id);
      const existingBookings = listBookingsForSalon(message.salon_id).filter(
        (b) => b.status !== 'cancelled',
      );
      const available = candidates
        .map((iso) => {
          const startMs = Date.parse(iso);
          const endMs = startMs + service.duration_min * 60_000;
          const freeStaff = staffMembers.find((st) => {
            return !existingBookings.some(
              (b) =>
                b.staff_id === st.id &&
                Date.parse(b.start_time) < endMs &&
                Date.parse(b.end_time) > startMs,
            );
          });
          if (!freeStaff) return null;
          const localTime = new Date(iso).toLocaleTimeString('en-US', {
            timeZone: salon.timezone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });
          return {
            startTimeISO: iso,
            localLabel: `${dateISO} ${localTime}`,
            staffId: freeStaff.id,
            staffName: freeStaff.name,
          };
        })
        .filter((s): s is NonNullable<typeof s> => s !== null);

      return {
        handedOff: false,
        output: {
          service: service.name,
          timezone: salon.timezone,
          available_slots: available.slice(0, 6),
        },
      };
    }

    case 'create_booking': {
      const result = createBookingRecord({
        salonId: message.salon_id,
        customerId: message.customer_id,
        serviceId: Number(rawArgs['serviceId']),
        staffId: rawArgs['staffId'] ? Number(rawArgs['staffId']) : null,
        sourceChannel: message.channel,
        startTimeISO: String(rawArgs['startTimeISO'] || ''),
        notes: typeof rawArgs['notes'] === 'string' ? rawArgs['notes'] : undefined,
      });
      if (!result.ok) {
        return { handedOff: false, output: { error: result.error } };
      }
      return {
        handedOff: false,
        output: {
          ok: true,
          booking_id: result.booking.id,
          service: result.booking.service_name,
          staff: result.booking.staff_name,
          price: `${result.booking.currency_code} ${result.booking.price_amount}`,
          start_time: result.booking.start_time,
          status: result.booking.status,
        },
      };
    }

    case 'list_my_bookings': {
      const list = listBookingsForSalon(message.salon_id, message.customer_id);
      return {
        handedOff: false,
        output: {
          bookings: list.map((b) => ({
            id: b.id,
            service: b.service_name,
            staff: b.staff_name,
            start_time: b.start_time,
            status: b.status,
            source_channel: b.source_channel,
          })),
        },
      };
    }

    case 'reschedule_booking': {
      const result = rescheduleBookingRecord({
        salonId: message.salon_id,
        customerId: message.customer_id,
        bookingId: Number(rawArgs['bookingId']),
        newStartTimeISO: String(rawArgs['newStartTimeISO'] || ''),
      });
      return {
        handedOff: false,
        output: result.ok ? { ok: true, booking: result.booking } : { error: result.error },
      };
    }

    case 'cancel_booking': {
      const result = cancelBookingRecord({
        salonId: message.salon_id,
        customerId: message.customer_id,
        bookingId: Number(rawArgs['bookingId']),
        reason: typeof rawArgs['reason'] === 'string' ? rawArgs['reason'] : undefined,
      });
      return {
        handedOff: false,
        output: result.ok ? { ok: true, booking: result.booking } : { error: result.error },
      };
    }

    case 'request_human_handoff': {
      const reason = String(rawArgs['reason'] || 'Customer requested staff assistance');
      setConversationHandoff({
        conversationId,
        pausedByStaff: true,
        reason,
      });
      return {
        handedOff: true,
        output: { ok: true, paused_by_staff: true, reason },
      };
    }

    default:
      return { handedOff: false, output: { error: `Unknown tool: ${toolName}` } };
  }
}
