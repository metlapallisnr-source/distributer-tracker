// API Configuration - Centralized endpoint management
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const API_ENDPOINTS = {
  // Distributor endpoints
  distributors: `${API_BASE_URL}/distributor_performance_coverage`,
  distributorDetail: (id) => `${API_BASE_URL}/distributor_performance_coverage/${id}/detail`,
  distributorUpdate: (id) => `${API_BASE_URL}/distributor_performance_coverage/${id}`,
  distributorStatusUpdate: (id) => `${API_BASE_URL}/distributor_performance_coverage/${id}/status`,
  
  // Reports endpoints
  reportsSummary: `${API_BASE_URL}/reports/summary`
};

// Helper function for API calls with error handling
export const fetchAPI = async (url, options = {}) => {
  try {
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      },
      ...options
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
};

// Distributor API methods
export const distributorAPI = {
  // Get list of distributors with pagination and filters
  getList: async (page = 1, search = '', status = '') => {
    let url = `${API_ENDPOINTS.distributors}?page=${page}`;
    if (search) url += `&search=${search}`;
    if (status) url += `&status=${status}`;
    return fetchAPI(url);
  },

  // Get single distributor with history
  getDetail: async (id) => {
    return fetchAPI(API_ENDPOINTS.distributorDetail(id));
  },

  // Create new distributor
  create: async (data) => {
    return fetchAPI(API_ENDPOINTS.distributors, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // Update distributor
  update: async (id, data) => {
    return fetchAPI(API_ENDPOINTS.distributorUpdate(id), {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // Update distributor status
  updateStatus: async (id, status) => {
    return fetchAPI(API_ENDPOINTS.distributorStatusUpdate(id), {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  }
};

// Reports API methods
export const reportsAPI = {
  // Get summary metrics and time series data
  getSummary: async () => {
    return fetchAPI(API_ENDPOINTS.reportsSummary);
  }
};
