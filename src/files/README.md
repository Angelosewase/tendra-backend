# Files API Documentation

This document describes the file management API endpoints for storing, retrieving, and managing files associated with tenders, users, and businesses.

## Overview

The Files API provides comprehensive file management capabilities including:
- File upload and storage in Cloudflare R2
- CRUD operations (Create, Read, Update, Delete)
- Bulk operations (trash, restore, delete)
- Presigned URLs for direct client-to-storage operations
- File streaming and download
- Trash/restore functionality

All endpoints require JWT authentication via Bearer token in the Authorization header.

## Base URL

All endpoints are prefixed with `/api/files`

## Authentication

All endpoints require JWT authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

## Endpoints

### 1. Upload File

Upload a file with metadata (tenderId, businessId, description, tags).

**Endpoint:** `POST /api/files/upload`

**Content-Type:** `multipart/form-data`

**Request Body:**
- `file` (required): The file to upload
- `tenderId` (required): Tender ID associated with the file
- `businessId` (required): Business ID associated with the file
- `description` (optional): File description
- `tags` (optional): Array of tags (can be sent as JSON string or array)
- `metadata` (optional): Additional metadata as JSON object (sent as JSON string)

**Example using cURL:**
```bash
curl -X POST http://localhost:3030/api/files/upload \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "file=@/path/to/file.pdf" \
  -F "tenderId=tender-123" \
  -F "businessId=business-456" \
  -F "description=Project proposal document" \
  -F 'tags=["proposal", "important"]'
```

**Example using JavaScript (FormData):**
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('tenderId', 'tender-123');
formData.append('businessId', 'business-456');
formData.append('description', 'Project proposal document');
formData.append('tags', JSON.stringify(['proposal', 'important']));

const response = await fetch('http://localhost:3030/api/files/upload', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
});

const result = await response.json();
```

**Response:**
```json
{
  "_id": "file-id-123",
  "fileName": "uuid-generated-name.pdf",
  "originalName": "file.pdf",
  "key": "files/tender-123/business-456/user-id/uuid-generated-name.pdf",
  "mimeType": "application/pdf",
  "size": 1024000,
  "tenderId": "tender-123",
  "userId": "user-id",
  "businessId": "business-456",
  "description": "Project proposal document",
  "tags": ["proposal", "important"],
  "isTrashed": false,
  "isActive": true,
  "createdAt": "2024-01-20T10:30:00.000Z",
  "updatedAt": "2024-01-20T10:30:00.000Z"
}
```

---

### 2. List Files

Retrieve a list of files with optional filtering and pagination.

**Endpoint:** `GET /api/files`

**Query Parameters:**
- `tenderId` (optional): Filter by tender ID
- `businessId` (optional): Filter by business ID
- `includeTrashed` (optional, default: false): Include trashed files in results
- `onlyTrashed` (optional, default: false): Show only trashed files
- `search` (optional): Search in file name, description, or tags
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 20): Items per page

**Example:**
```bash
curl -X GET "http://localhost:3030/api/files?tenderId=tender-123&page=1&limit=20" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response:**
```json
{
  "files": [
    {
      "_id": "file-id-123",
      "fileName": "document.pdf",
      "originalName": "document.pdf",
      "key": "files/tender-123/business-456/user-id/document.pdf",
      "mimeType": "application/pdf",
      "size": 1024000,
      "tenderId": "tender-123",
      "userId": "user-id",
      "businessId": "business-456",
      "isTrashed": false,
      "createdAt": "2024-01-20T10:30:00.000Z"
    }
  ],
  "total": 50,
  "page": 1,
  "limit": 20,
  "totalPages": 3
}
```

---

### 3. Get File by ID

Retrieve file metadata by ID.

**Endpoint:** `GET /api/files/:id`

**Example:**
```bash
curl -X GET http://localhost:3030/api/files/file-id-123 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response:**
```json
{
  "_id": "file-id-123",
  "fileName": "document.pdf",
  "originalName": "document.pdf",
  "key": "files/tender-123/business-456/user-id/document.pdf",
  "mimeType": "application/pdf",
  "size": 1024000,
  "tenderId": "tender-123",
  "userId": "user-id",
  "businessId": "business-456",
  "description": "Project proposal",
  "tags": ["proposal"],
  "isTrashed": false,
  "createdAt": "2024-01-20T10:30:00.000Z"
}
```

---

### 4. Update File Metadata

Update file description, tags, or metadata.

**Endpoint:** `PUT /api/files/:id`

**Request Body:**
```json
{
  "description": "Updated description",
  "tags": ["tag1", "tag2"],
  "metadata": {
    "customField": "value"
  }
}
```

**Example:**
```bash
curl -X PUT http://localhost:3030/api/files/file-id-123 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "description": "Updated description",
    "tags": ["tag1", "tag2"]
  }'
```

**Response:** Updated file object

---

### 5. Move File to Trash (Soft Delete)

Move a file to trash without permanently deleting it.

**Endpoint:** `DELETE /api/files/:id/trash`

**Example:**
```bash
curl -X DELETE http://localhost:3030/api/files/file-id-123/trash \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response:** File object with `isTrashed: true`

---

### 6. Restore File from Trash

Restore a file from trash.

**Endpoint:** `PUT /api/files/:id/restore`

**Example:**
```bash
curl -X PUT http://localhost:3030/api/files/file-id-123/restore \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response:** File object with `isTrashed: false`

---

### 7. Permanently Delete File

Permanently delete a file from both database and storage.

**Endpoint:** `DELETE /api/files/:id`

**Example:**
```bash
curl -X DELETE http://localhost:3030/api/files/file-id-123 \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**Response:**
```json
{
  "message": "File deleted successfully"
}
```

---

### 8. Bulk Trash Files

Move multiple files to trash at once.

**Endpoint:** `POST /api/files/bulk/trash`

**Request Body:**
```json
{
  "fileIds": ["file-id-1", "file-id-2", "file-id-3"]
}
```

**Example:**
```bash
curl -X POST http://localhost:3030/api/files/bulk/trash \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileIds": ["file-id-1", "file-id-2", "file-id-3"]
  }'
```

**Response:**
```json
{
  "success": 2,
  "failed": 1,
  "errors": [
    "file-id-3: File not found"
  ]
}
```

---

### 9. Bulk Restore Files

Restore multiple files from trash at once.

**Endpoint:** `POST /api/files/bulk/restore`

**Request Body:**
```json
{
  "fileIds": ["file-id-1", "file-id-2"]
}
```

**Example:**
```bash
curl -X POST http://localhost:3030/api/files/bulk/restore \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileIds": ["file-id-1", "file-id-2"]
  }'
```

**Response:**
```json
{
  "success": 2,
  "failed": 0,
  "errors": []
}
```

---

### 10. Bulk Delete Files

Permanently delete multiple files at once.

**Endpoint:** `POST /api/files/bulk/delete`

**Request Body:**
```json
{
  "fileIds": ["file-id-1", "file-id-2"]
}
```

**Example:**
```bash
curl -X POST http://localhost:3030/api/files/bulk/delete \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileIds": ["file-id-1", "file-id-2"]
  }'
```

**Response:**
```json
{
  "success": 2,
  "failed": 0,
  "errors": []
}
```

---

### 11. Download File

Download a file as a binary stream.

**Endpoint:** `GET /api/files/:id/download`

**Example:**
```bash
curl -X GET http://localhost:3030/api/files/file-id-123/download \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -o downloaded-file.pdf
```

**JavaScript Example:**
```javascript
const response = await fetch('http://localhost:3030/api/files/file-id-123/download', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});

const blob = await response.blob();
const url = window.URL.createObjectURL(blob);
const a = document.createElement('a');
a.href = url;
a.download = 'file.pdf';
a.click();
```

**Response:** Binary file content with appropriate Content-Type and Content-Disposition headers

---

### 12. Stream File

Stream a file for inline viewing.

**Endpoint:** `GET /api/files/:id/stream`

**Example:**
```bash
curl -X GET http://localhost:3030/api/files/file-id-123/stream \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

**JavaScript Example:**
```javascript
const response = await fetch('http://localhost:3030/api/files/file-id-123/stream', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});

const blob = await response.blob();
const url = window.URL.createObjectURL(blob);
window.open(url); // Opens in new tab for viewing
```

**Response:** File stream with Content-Type header set for inline viewing

---

### 13. Generate Presigned URL

Generate a presigned URL for direct client-to-storage operations.

**Endpoint:** `POST /api/files/presigned-url`

**Request Body:**
```json
{
  "fileId": "file-id-123",
  "operation": "GET",
  "expiresIn": 3600
}
```

**Available Operations:**
- `GET` - Download file (default)
- `PUT` - Upload/replace file
- `DELETE` - Delete file directly from storage
- `HEAD` - Check file metadata/existence

**Example:**
```bash
curl -X POST http://localhost:3030/api/files/presigned-url \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileId": "file-id-123",
    "operation": "GET",
    "expiresIn": 3600
  }'
```

**Response:**
```json
{
  "url": "https://r2-storage-url.com/presigned-url-with-signature",
  "operation": "GET",
  "expiresIn": 3600,
  "fileId": "file-id-123"
}
```

**Using Presigned URL:**
```javascript
// For GET operation (download)
const response = await fetch(presignedUrl);
const blob = await response.blob();

// For PUT operation (upload)
await fetch(presignedUrl, {
  method: 'PUT',
  body: fileBlob,
  headers: {
    'Content-Type': 'application/pdf'
  }
});

// For DELETE operation
await fetch(presignedUrl, {
  method: 'DELETE'
});

// For HEAD operation (check metadata)
const response = await fetch(presignedUrl, {
  method: 'HEAD'
});
console.log(response.headers.get('Content-Length'));
```

---

### 14. Bulk Generate Presigned URLs

Generate presigned URLs for multiple files at once.

**Endpoint:** `POST /api/files/presigned-urls/bulk`

**Request Body:**
```json
{
  "fileIds": ["file-id-1", "file-id-2", "file-id-3"],
  "operation": "GET",
  "expiresIn": 3600
}
```

**Example:**
```bash
curl -X POST http://localhost:3030/api/files/presigned-urls/bulk \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileIds": ["file-id-1", "file-id-2", "file-id-3"],
    "operation": "GET",
    "expiresIn": 3600
  }'
```

**Response:**
```json
{
  "results": [
    {
      "fileId": "file-id-1",
      "url": "https://r2-storage-url.com/presigned-url-1"
    },
    {
      "fileId": "file-id-2",
      "url": "https://r2-storage-url.com/presigned-url-2"
    },
    {
      "fileId": "file-id-3",
      "url": "",
      "error": "File not found"
    }
  ],
  "operation": "GET",
  "expiresIn": 3600,
  "total": 3,
  "success": 2,
  "failed": 1
}
```

---

### 15. Generate Presigned Upload URL

Generate a presigned URL for direct file upload to storage (without going through the API).

**Endpoint:** `POST /api/files/presigned-upload-url`

**Request Body:**
```json
{
  "tenderId": "tender-123",
  "businessId": "business-456",
  "fileName": "document.pdf",
  "contentType": "application/pdf",
  "expiresIn": 3600
}
```

**Example:**
```bash
curl -X POST http://localhost:3030/api/files/presigned-upload-url \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "tenderId": "tender-123",
    "businessId": "business-456",
    "fileName": "document.pdf",
    "contentType": "application/pdf",
    "expiresIn": 3600
  }'
```

**Response:**
```json
{
  "url": "https://r2-storage-url.com/presigned-upload-url",
  "key": "files/tender-123/business-456/user-id/uuid-generated-name.pdf"
}
```

**Using Presigned Upload URL:**
```javascript
// Upload file directly to R2
const response = await fetch(presignedUrl, {
  method: 'PUT',
  body: fileBlob,
  headers: {
    'Content-Type': 'application/pdf'
  }
});

// After successful upload, you may want to create a file record
// by calling the upload endpoint or creating it manually
```

---

## Error Responses

All endpoints may return the following error responses:

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Upload failed: Error message",
  "error": "Bad Request"
}
```

### 401 Unauthorized
```json
{
  "statusCode": 401,
  "message": "Invalid or missing token",
  "error": "Unauthorized"
}
```

### 403 Forbidden
```json
{
  "statusCode": 403,
  "message": "You do not have access to this file",
  "error": "Forbidden"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "File with ID file-id-123 not found",
  "error": "Not Found"
}
```

---

## File Storage Structure

Files are stored in Cloudflare R2 with the following path structure:

```
files/{tenderId}/{businessId}/{userId}/{unique-filename}
```

This organization allows for:
- Easy filtering by tender or business
- User-specific file isolation
- Efficient querying and management

---

## Best Practices

1. **File Upload**: Use the upload endpoint for files that need metadata tracking. Use presigned URLs for large files or direct client-to-storage uploads.

2. **Presigned URLs**: 
   - Use appropriate expiration times (default: 3600 seconds / 1 hour)
   - Maximum expiration: 604800 seconds (7 days)
   - Minimum expiration: 60 seconds

3. **Bulk Operations**: Use bulk endpoints when operating on multiple files to reduce API calls.

4. **Trash vs Delete**: 
   - Use trash for temporary removal (can be restored)
   - Use delete for permanent removal

5. **File Access**: Users can only access files they own (same userId). Business-level access control can be added if needed.

6. **Search**: Use the search parameter to find files by name, description, or tags.

---

## Example Workflow

### Complete File Management Workflow

```javascript
// 1. Upload a file
const uploadResponse = await fetch('/api/files/upload', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}` },
  body: formData
});
const file = await uploadResponse.json();

// 2. Get presigned URL for sharing
const presignedResponse = await fetch('/api/files/presigned-url', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    fileId: file._id,
    operation: 'GET',
    expiresIn: 3600
  })
});
const { url } = await presignedResponse.json();

// 3. Share the presigned URL (expires in 1 hour)

// 4. Update file metadata
await fetch(`/api/files/${file._id}`, {
  method: 'PUT',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    description: 'Updated description',
    tags: ['updated', 'tag']
  })
});

// 5. Move to trash when no longer needed
await fetch(`/api/files/${file._id}/trash`, {
  method: 'DELETE',
  headers: { 'Authorization': `Bearer ${token}` }
});

// 6. Restore if needed
await fetch(`/api/files/${file._id}/restore`, {
  method: 'PUT',
  headers: { 'Authorization': `Bearer ${token}` }
});

// 7. Permanently delete
await fetch(`/api/files/${file._id}`, {
  method: 'DELETE',
  headers: { 'Authorization': `Bearer ${token}` }
});
```

---

## Swagger Documentation

Interactive API documentation is available at:
```
http://localhost:3030/api/docs
```

Navigate to the "Files" section to see all available endpoints with interactive testing capabilities.

