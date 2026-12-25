import apiClient from './client';

export interface MemberRegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
}

export const authApi = {
  login: (email: string, password: string) =>
    apiClient.post('/auth/login', { email, password }),

  adminLogin: (email: string, password: string) =>
    apiClient.post('/auth/admin/login', { email, password }),

  register: (data: MemberRegisterPayload) =>
    apiClient.post('/auth/register', data),

  getMe: () => apiClient.get('/auth/me'),
};
