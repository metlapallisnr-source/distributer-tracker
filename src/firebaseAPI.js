// Firebase Firestore API - Replaces backend/backend.js
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  writeBatch,
  doc,
  serverTimestamp,
  Timestamp
} from 'firebase/firestore';
import { db } from './firebase';

const DISTRIBUTORS_COLLECTION = 'distributors';
const AUDIT_LOGS_COLLECTION = 'auditLogs';

// Helper to add audit log
const addAuditLog = async (distributorId, action, status) => {
  try {
    console.log('📝 Creating audit log:', { distributorId, action, status });
    await addDoc(collection(db, AUDIT_LOGS_COLLECTION), {
      distributor_id: distributorId,
      action_taken: action,
      status: status,
      created_at: serverTimestamp()
    });
    console.log('✅ Audit log created successfully');
  } catch (error) {
    console.error('❌ Error adding audit log:', error);
    console.error('Error code:', error.code);
    console.error('Error message:', error.message);
  }
};

// Distributor API
export const distributorAPI = {
  // Get list with pagination and filters
  getList: async (page = 1, search = '', status = '') => {
    try {
      console.log('📥 Fetching records:', { page, search, status });
      const pageSize = 20;

      let docs = [];

      try {
        // Attempt server-side status filter + orderBy (requires composite index in Firestore)
        const constraints = [];
        if (status) {
          constraints.push(where('status', '==', status));
          console.log('  🔍 Filtering by status (server-side):', status);
        }
        const q_ref = query(
          collection(db, DISTRIBUTORS_COLLECTION),
          ...constraints,
          orderBy('created_at', 'desc')
        );
        const snapshot = await getDocs(q_ref);
        docs = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data(),
          created_at: d.data().created_at?.toDate?.() || new Date()
        }));
      } catch (indexError) {
        // Fallback: fetch all docs and filter client-side
        // (happens when composite index is not yet created in Firebase console)
        console.warn('⚠️ Composite index missing — falling back to client-side filter. Error:', indexError.message);
        const snapshot = await getDocs(collection(db, DISTRIBUTORS_COLLECTION));
        docs = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data(),
          created_at: d.data().created_at?.toDate?.() || new Date()
        }));
        // Sort client-side
        docs.sort((a, b) => b.created_at - a.created_at);
        // Apply status filter client-side
        if (status) {
          docs = docs.filter(d => d.status === status);
          console.log('  🔍 Client-side status filter applied:', status, '→', docs.length, 'docs');
        }
      }

      // Apply search filter client-side (partial text match)
      if (search) {
        const searchLower = search.toLowerCase();
        const beforeCount = docs.length;
        docs = docs.filter(d =>
          (d.territory_coverage?.toLowerCase() || '').includes(searchLower) ||
          (d.status?.toLowerCase() || '').includes(searchLower)
        );
        console.log('  🔍 Search filtered', beforeCount, '→', docs.length, 'docs by:', search);
      }

      // Apply pagination after all filtering
      const totalRecords = docs.length;
      const startIdx = (page - 1) * pageSize;
      const endIdx = startIdx + pageSize;
      const paginatedDocs = docs.slice(startIdx, endIdx);

      console.log('✅ Retrieved', paginatedDocs.length, 'records (page', page, 'of', Math.ceil(totalRecords / pageSize) || 1, ')');

      return {
        success: true,
        pagination: {
          total_records: totalRecords,
          current_page: page,
          total_pages: Math.ceil(totalRecords / pageSize) || 1,
          limit: pageSize
        },
        data: paginatedDocs
      };
    } catch (error) {
      console.error('❌ getList error:', error);
      return {
        success: false,
        message: error.message,
        data: []
      };
    }
  },

  // Create new distributor
  create: async (data) => {
    try {
      console.log('📤 Creating new distributor:', data);
      const newDoc = {
        ...data,
        status: data.status || 'Active',
        created_at: serverTimestamp(),
        updated_at: serverTimestamp()
      };

      console.log('📝 Adding document to Firestore...');
      const docRef = await addDoc(collection(db, DISTRIBUTORS_COLLECTION), newDoc);
      console.log('✅ Document created with ID:', docRef.id);

      // Add audit log
      await addAuditLog(docRef.id, 'Initial Distributor Record Created Manually', data.status || 'Active');

      return {
        success: true,
        data: {
          id: docRef.id,
          ...newDoc
        }
      };
    } catch (error) {
      console.error('❌ Error in create:', error);
      console.error('Error code:', error.code);
      console.error('Error message:', error.message);
      return {
        success: false,
        message: error.message
      };
    }
  },

  // Get single distributor with history
  getDetail: async (id) => {
    try {
      const docRef = doc(db, DISTRIBUTORS_COLLECTION, id);
      const docSnapshot = await getDoc(docRef);

      if (!docSnapshot.exists()) {
        return {
          success: false,
          message: 'Distributor record not found',
          code: 404
        };
      }

      // Get audit logs
      const auditQuery = query(
        collection(db, AUDIT_LOGS_COLLECTION),
        where('distributor_id', '==', id)
      );

      const auditSnapshot = await getDocs(auditQuery);
      const history = auditSnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        created_at: doc.data().created_at?.toDate?.() || new Date()
      }));

      // Sort client-side desc to avoid composite index requirements
      history.sort((a, b) => b.created_at - a.created_at);

      return {
        success: true,
        data: {
          id: docSnapshot.id,
          ...docSnapshot.data(),
          created_at: docSnapshot.data().created_at?.toDate?.() || new Date(),
          history
        }
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        code: 500
      };
    }
  },

  // Update distributor
  update: async (id, data) => {
    try {
      const docRef = doc(db, DISTRIBUTORS_COLLECTION, id);
      const updateData = {
        ...data,
        updated_at: serverTimestamp()
      };

      await updateDoc(docRef, updateData);

      // Add audit log
      await addAuditLog(id, 'Full profile record modified via structural dashboard execution update', data.status);

      return {
        success: true,
        data: {
          id,
          ...updateData
        }
      };
    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  },

  // Update status
  updateStatus: async (id, status) => {
    try {
      if (!['Active', 'Completed', 'Archived'].includes(status)) {
        return {
          success: false,
          message: 'Invalid status'
        };
      }

      const docRef = doc(db, DISTRIBUTORS_COLLECTION, id);
      await updateDoc(docRef, {
        status,
        updated_at: serverTimestamp()
      });

      // Add audit log
      await addAuditLog(id, `Status explicitly altered transition parameters directly to ${status}`, status);

      return {
        success: true,
        data: {
          id,
          status
        }
      };
    } catch (error) {
      return {
        success: false,
        message: error.message
      };
    }
  }
};

// Reports API
export const reportsAPI = {
  // Get summary metrics
  getSummary: async () => {
    try {
      const snapshot = await getDocs(collection(db, DISTRIBUTORS_COLLECTION));
      const docs = snapshot.docs.map(doc => doc.data());

      const metrics = {
        total_distributors: docs.length,
        active_count: docs.filter(d => d.status === 'Active').length,
        completed_count: docs.filter(d => d.status === 'Completed').length,
        archived_count: docs.filter(d => d.status === 'Archived').length,
        total_off_take: docs.reduce((sum, d) => sum + (parseInt(d.monthly_off_take) || 0), 0),
        total_returns: docs.reduce((sum, d) => sum + (parseInt(d.returns) || 0), 0),
        total_dues: docs.reduce((sum, d) => sum + (parseFloat(d.outstanding_dues) || 0), 0),
        total_new_outlets: docs.reduce((sum, d) => sum + (parseInt(d.new_outlet_additions) || 0), 0)
      };

      // Generate 30-day time series (simulated)
      const timeSeries30Days = [];
      for (let i = 30; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];

        timeSeries30Days.push({
          date: dateStr,
          offTake: Math.floor(Math.random() * 1500) + 2000,
          returns: Math.floor(Math.random() * 150) + 20,
          newOutlets: Math.floor(Math.random() * 8) + 1
        });
      }

      return {
        success: true,
        metrics,
        timeSeries30Days
      };
    } catch (error) {
      return {
        success: false,
        message: error.message,
        metrics: {},
        timeSeries30Days: []
      };
    }
  }
};

// Delete distributor (bonus)
export const deleteDistributor = async (id) => {
  try {
    const docRef = doc(db, DISTRIBUTORS_COLLECTION, id);
    await deleteDoc(docRef);

    // Add audit log
    await addAuditLog(id, 'Distributor record deleted', 'Deleted');

    return {
      success: true,
      message: 'Distributor deleted successfully'
    };
  } catch (error) {
    return {
      success: false,
      message: error.message
    };
  }
};
