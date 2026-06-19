# Firebase Setup Guide

## Step 1: Firebase Firestore Rules (REQUIRED)

Go to your Firebase Console:
1. Navigate to **Firestore Database**
2. Click on the **Rules** tab
3. Replace the existing rules with the appropriate ruleset (see below)
4. Click **Publish**

### Development Rules (for testing)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Allow anyone to read and write distributor data
    match /distributors/{document=**} {
      allow read, write: if true;
    }
    
    // Audit logs - readable and creatable by anyone
    match /auditLogs/{document=**} {
      allow read: if true;
      allow create: if true;
      allow update, delete: if false;
    }
  }
}
```

### Production Rules (with authentication)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Only authenticated users can access their data
    match /distributors/{uid}/{document=**} {
      allow read, write: if request.auth.uid == uid;
    }
    
    // Audit logs - only authenticated users
    match /auditLogs/{uid}/{document=**} {
      allow read: if request.auth.uid == uid;
      allow create: if request.auth.uid == uid;
      allow update, delete: if false;
    }
  }
}
```

## Step 2: Data Structure in Firestore

Your application uses two collections:

### Collection: `distributors`
Documents contain:
```javascript
{
  territory_coverage: string,      // e.g., "Hyderabad North District A"
  monthly_off_take: number,        // Cases sold
  returns: number,                 // Defective/expired cases
  outstanding_dues: number,        // INR amount
  new_outlet_additions: number,    // Number of new outlets
  status: string,                  // "Active", "Completed", or "Archived"
  created_at: timestamp,           // Auto-generated
  updated_at: timestamp            // Auto-updated
}
```

### Collection: `auditLogs`
Documents contain:
```javascript
{
  distributor_id: string,    // Reference to distributor document ID
  action_taken: string,      // Description of the action
  status: string,            // Current status at time of action
  created_at: timestamp      // Auto-generated
}
```

## Step 3: Running the Application

### Start Frontend (with Firebase)
```bash
npm run dev
```
The application will now use Firebase Firestore instead of the PostgreSQL backend.

### Features Now Using Firebase
- ✅ Create new distributor records
- ✅ View list of all distributors (paginated)
- ✅ Search and filter by status
- ✅ View individual distributor details with audit history
- ✅ View reports and metrics
- ✅ Automatic audit logging on all changes

## Step 4: Environment Configuration

Create a `.env.local` file (if needed):
```
VITE_APP_ID=distributer-tracker
```

The Firebase configuration is hardcoded in `src/firebase.js` but you can move it to environment variables if needed.

## Step 5: Testing

### Test Create Record
1. Open http://localhost:5174
2. Click "Log Distributor Performance Metrics"
3. Fill in the form
4. Click Submit
5. You should see: "Record securely updated into central storage engine."

### Test View Records
1. Click "Dashboard"
2. Verify records appear in the table
3. Try searching by territory name
4. Try filtering by status

### Test View Details
1. Click on any record in the Dashboard
2. View full details and audit history

### Test Reports
1. Click "Reports"
2. Verify metrics are displayed
3. Check charts show data

## Firestore Console Verification

After performing actions:
1. Go to Firebase Console → Firestore Database
2. Click on **distributors** collection
3. Verify your new records appear
4. Click on **auditLogs** collection
5. Verify audit logs are being created

## Troubleshooting

### "Permission denied" error
- **Issue**: Firestore rules are too restrictive
- **Solution**: Check that you've published the development rules above

### No data appearing
- **Issue**: Collections don't exist yet
- **Solution**: Create the first record via the form; Firestore will create collections automatically

### Timestamps showing as [object Object]
- **Issue**: Firestore Timestamp objects not converted to dates
- **Solution**: Already handled in `firebaseAPI.js` with `.toDate()` conversion

### Searches not working
- **Issue**: Firestore doesn't support partial text search without indexes
- **Solution**: Create a Firestore composite index when prompted, or use Algolia for production

## Migration from PostgreSQL

If you want to keep the PostgreSQL backend running:
1. The backend is still available at `npm run server` on port 5000
2. Comment out the Firebase imports in `App.jsx` and uncomment the old API imports
3. Switch back by reverting to the `api.js` file instead of `firebaseAPI.js`

## Next Steps

1. **Authentication** (Optional): Implement Firebase Authentication for multi-user support
   - Install: `npm install @firebase/auth`
   - Create login/signup screens
   - Update production rules to use `request.auth.uid`

2. **Real-time Sync** (Optional): Add real-time listeners for live data updates
   - Use `onSnapshot()` instead of `getDocs()`
   - Updates will push instantly to all users

3. **Backup** (Recommended): Set up Firestore backups in Firebase Console
   - Schedule daily backups
   - Export to Google Cloud Storage

## Summary

✅ Firebase Firestore is now your primary database
✅ All data is persisted in the cloud
✅ Audit logs track all changes
✅ Development rules allow testing
✅ Production rules ready for when you add authentication
