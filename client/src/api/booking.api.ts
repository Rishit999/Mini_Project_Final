import apiClient from './client';

export const bookingApi = {
  createBooking: (slotId: number) =>
    apiClient.post('/bookings', { slotId }),

  checkout: (data: {
    slotId: number;
    trainerId?: number | null;
    couponCode?: string;
    paymentMethod: string;
    idempotencyKey?: string;
  }) => apiClient.post('/bookings/checkout', data),

  validateCoupon: (data: {
    code: string;
    slotId: number;
    trainerId?: number | null;
  }) => apiClient.post('/bookings/validate-coupon', data),

  getCoupons: () =>
    apiClient.get('/bookings/coupons'),

  getTrainers: () =>
    apiClient.get('/bookings/trainers'),

  getBenefitsStatus: (slotDate?: string) =>
    apiClient.get('/bookings/benefits-status', { params: slotDate ? { slotDate } : undefined }),

  getBookings: () =>
    apiClient.get('/bookings'),

  cancelBooking: (id: number, data?: { reason?: string; notes?: string }) =>
    apiClient.put(`/bookings/${id}/cancel`, data),

  checkEligibility: (slotId: number) =>
    apiClient.post('/bookings/check-eligibility', { slotId }),

  checkin: (qrToken: string) =>
    apiClient.post('/bookings/checkin', { qrToken }),
};

export const slotApi = {
  getSlots: (params?: { sectionId?: number; date?: string }) =>
    apiClient.get('/slots', { params }),

  getSlotsByDate: (date: string, sectionId?: number) =>
    apiClient.get('/slots/by-date', { params: { date, sectionId } }),

  getSlotById: (id: number) =>
    apiClient.get(`/slots/${id}`),
};
