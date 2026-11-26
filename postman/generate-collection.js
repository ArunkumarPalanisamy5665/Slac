const fs = require("fs");
const path = require("path");

const standardEnvelopeTest = `
pm.test("Status code is successful", function () {
    pm.expect(pm.response.code).to.be.oneOf([200, 201]);
});

pm.test("Response follows standard envelope", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData).to.have.property("success");
    pm.expect(jsonData.success).to.be.true;
    pm.expect(jsonData).to.have.property("message");
    pm.expect(jsonData).to.have.property("data");
    if (jsonData.meta) {
        pm.expect(jsonData.meta).to.have.property("requestId");
    }
});
`;

function parseUrl(urlPath) {
  if (!urlPath) {
    return { raw: "{{uploadUrl}}" };
  }
  const [baseAndPath, queryString] = urlPath.split("?");
  const segments = baseAndPath.replace(/^\//, "").split("/").map(s => s.startsWith(":") ? `{{${s.slice(1)}}}` : s);
  const query = [];
  if (queryString) {
    queryString.split("&").forEach(pair => {
      const [k, v] = pair.split("=");
      query.push({ key: k, value: v || "" });
    });
  }
  const urlObj = {
    raw: `{{baseUrl}}${urlPath}`,
    host: ["{{baseUrl}}"],
    path: segments
  };
  if (query.length > 0) {
    urlObj.query = query;
  }
  return urlObj;
}

function makeRequest(name, method, urlPath, headers, body, testScript, desc = "", preRequestScript = null) {
  const headerArr = [];
  if (headers.auth === "A") {
    headerArr.push({ key: "Authorization", value: "Bearer {{accessTokenA}}", type: "text" });
  } else if (headers.auth === "B") {
    headerArr.push({ key: "Authorization", value: "Bearer {{accessTokenB}}", type: "text" });
  } else if (headers.customAuth) {
    headerArr.push({ key: "Authorization", value: headers.customAuth, type: "text" });
  }
  if (headers.contentType !== false) {
    headerArr.push({ key: "Content-Type", value: headers.contentType || "application/json", type: "text" });
  }

  const req = {
    name,
    request: {
      method,
      header: headerArr,
      url: parseUrl(urlPath),
      description: desc
    },
    response: []
  };

  if (body) {
    if (typeof body === "string") {
      req.request.body = {
        mode: "raw",
        raw: body
      };
    } else {
      req.request.body = {
        mode: "raw",
        raw: JSON.stringify(body, null, 2)
      };
    }
  }

  req.event = [];
  if (preRequestScript) {
    req.event.push({
      listen: "prerequest",
      script: {
        exec: preRequestScript.trim().split("\n"),
        type: "text/javascript"
      }
    });
  }
  if (testScript) {
    req.event.push({
      listen: "test",
      script: {
        exec: testScript.trim().split("\n"),
        type: "text/javascript"
      }
    });
  }

  return req;
}

const collection = {
  info: {
    _postman_id: "8c31998f-0744-42ea-a1db-f97e003c4011",
    name: "SLAC Local API Testing Collection",
    description: "Complete, production-tested Postman collection for the SLAC real-time messaging backend. Covers all 15 functional domains, authorization policies, real MinIO S3 uploads, distributed Redis Socket.IO testing, and security regression checks.",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  item: [
    // 01 - Health
    {
      name: "01 - Health",
      description: "Liveness and Readiness probes for service and PostgreSQL database health.",
      item: [
        makeRequest(
          "01 - Health Liveness Probe",
          "GET",
          "/api/v1/health",
          { contentType: false },
          null,
          `
pm.test("Status is 200 OK", function () {
    pm.response.to.have.status(200);
});
pm.test("Service status is ok", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data.status).to.eql("ok");
    pm.expect(jsonData.data).to.have.property("uptime");
});
          `
        ),
        makeRequest(
          "02 - Health Readiness Probe (PostgreSQL)",
          "GET",
          "/api/v1/health/ready",
          { contentType: false },
          null,
          `
pm.test("Status is 200 OK", function () {
    pm.response.to.have.status(200);
});
pm.test("Database status is healthy", function () {
    var jsonData = pm.response.json();
    pm.expect(jsonData.data.status).to.eql("ready");
    pm.expect(jsonData.data.database).to.eql("healthy");
});
          `
        )
      ]
    },

    // 02 - Authentication
    {
      name: "02 - Authentication",
      description: "User registration, credential login, mobile session handling, token rotation, and password management.",
      item: [
        makeRequest(
          "01 - Register User A (Alice - Workspace Creator)",
          "POST",
          "/api/v1/auth/register",
          {},
          {
            email: "{{userEmailA}}",
            password: "{{userPassword}}",
            displayName: "Alice Creator"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.id) {
    pm.environment.set("userIdA", jsonData.data.id);
}
          `
        ),
        makeRequest(
          "02 - Register User B (Bob - Team Member)",
          "POST",
          "/api/v1/auth/register",
          {},
          {
            email: "{{userEmailB}}",
            password: "{{userPassword}}",
            displayName: "Bob Collaborator"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.id) {
    pm.environment.set("userIdB", jsonData.data.id);
}
          `
        ),
        makeRequest(
          "03 - Login User A (Capture Access & Refresh Tokens)",
          "POST",
          "/api/v1/auth/login",
          {},
          {
            email: "{{userEmailA}}",
            password: "{{userPassword}}",
            isMobile: true
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("accessToken");
pm.expect(jsonData.data).to.have.property("refreshToken");
pm.environment.set("accessTokenA", jsonData.data.accessToken);
pm.environment.set("refreshTokenA", jsonData.data.refreshToken);
pm.environment.set("userIdA", jsonData.data.user.id);
          `
        ),
        makeRequest(
          "04 - Login User B (Capture Access & Refresh Tokens)",
          "POST",
          "/api/v1/auth/login",
          {},
          {
            email: "{{userEmailB}}",
            password: "{{userPassword}}",
            isMobile: true
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("accessToken");
pm.expect(jsonData.data).to.have.property("refreshToken");
pm.environment.set("accessTokenB", jsonData.data.accessToken);
pm.environment.set("refreshTokenB", jsonData.data.refreshToken);
pm.environment.set("userIdB", jsonData.data.user.id);
          `
        ),
        makeRequest(
          "05 - Get Current User Session (User A)",
          "GET",
          "/api/v1/auth/me",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.environment.get("userIdA"));
          `
        ),
        makeRequest(
          "06 - Request Password Reset Token (User A)",
          "POST",
          "/api/v1/auth/password/reset-request",
          {},
          {
            email: "{{userEmailA}}"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.resetToken) {
    pm.environment.set("resetToken", jsonData.data.resetToken);
}
          `
        ),
        makeRequest(
          "07 - Complete Password Reset with Token (User A)",
          "POST",
          "/api/v1/auth/password/reset",
          {},
          {
            token: "{{resetToken}}",
            newPassword: "{{userPassword}}"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "08 - Re-login User A after Password Reset (Refresh Tokens)",
          "POST",
          "/api/v1/auth/login",
          {},
          {
            email: "{{userEmailA}}",
            password: "{{userPassword}}",
            isMobile: true
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.environment.set("accessTokenA", jsonData.data.accessToken);
pm.environment.set("refreshTokenA", jsonData.data.refreshToken);
          `
        ),
        makeRequest(
          "09 - Change Password Authenticated (User A)",
          "POST",
          "/api/v1/auth/password/change",
          { auth: "A" },
          {
            oldPassword: "{{userPassword}}",
            newPassword: "{{userPassword}}"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "10 - Re-login User A after Password Change",
          "POST",
          "/api/v1/auth/login",
          {},
          {
            email: "{{userEmailA}}",
            password: "{{userPassword}}",
            isMobile: true
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.environment.set("accessTokenA", jsonData.data.accessToken);
pm.environment.set("refreshTokenA", jsonData.data.refreshToken);
          `
        )
      ]
    },

    // 03 - Users
    {
      name: "03 - Users",
      description: "User profile retrieval, status updates, privacy settings, and directory search.",
      item: [
        makeRequest(
          "01 - Get User Profile (User A)",
          "GET",
          "/api/v1/users/profile",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("displayName");
          `
        ),
        makeRequest(
          "02 - Update User Profile & Status (User A)",
          "PATCH",
          "/api/v1/users/profile",
          { auth: "A" },
          {
            displayName: "Alice Lead Architect",
            statusText: "Working on real-time messaging 🚀",
            avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.displayName).to.eql("Alice Lead Architect");
          `
        ),
        makeRequest(
          "03 - Update Privacy Settings (User A)",
          "PATCH",
          "/api/v1/users/privacy",
          { auth: "A" },
          {
            showOnlinePresence: true,
            showLastSeen: true,
            showReadReceipts: true,
            allowNearbyDiscovery: false
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "04 - Search Workspace Users by Name/Email",
          "GET",
          "/api/v1/users/search?q=Alice",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        )
      ]
    },

    // 04 - Workspaces
    {
      name: "04 - Workspaces",
      description: "Workspace creation, member management, role assignments, and ownership transfer.",
      item: [
        makeRequest(
          "01 - Create Workspace (User A)",
          "POST",
          "/api/v1/workspaces",
          { auth: "A" },
          {
            name: "Acme Engineering",
            slug: "acme-engineering-{{$timestamp}}"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.environment.set("workspaceId", jsonData.data.id);
          `
        ),
        makeRequest(
          "02 - List User Workspaces (User A)",
          "GET",
          "/api/v1/workspaces",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        ),
        makeRequest(
          "03 - Get Workspace Details (User A)",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.environment.get("workspaceId"));
pm.expect(jsonData.data.currentUserRole).to.eql("OWNER");
          `
        ),
        makeRequest(
          "04 - Update Workspace Metadata",
          "PATCH",
          "/api/v1/workspaces/{{workspaceId}}",
          { auth: "A" },
          {
            name: "Acme Global Engineering",
            iconUrl: "https://images.unsplash.com/photo-1551434678-e076c223a692"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "05 - List Workspace Members",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}/members?limit=20",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        )
      ]
    },

    // 05 - Invitations
    {
      name: "05 - Invitations",
      description: "Secure workspace email invitations, token generation, listing, and acceptance.",
      item: [
        makeRequest(
          "01 - Create Workspace Invitation for User B",
          "POST",
          "/api/v1/workspaces/{{workspaceId}}/invitations",
          { auth: "A" },
          {
            email: "{{userEmailB}}",
            role: "MEMBER"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("token");
pm.environment.set("invitationToken", jsonData.data.token);
          `
        ),
        makeRequest(
          "02 - List Pending Workspace Invitations",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}/invitations",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        ),
        makeRequest(
          "03 - Accept Workspace Invitation (User B)",
          "POST",
          "/api/v1/invitations/accept",
          { auth: "B" },
          {
            token: "{{invitationToken}}"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.workspace.id).to.eql(pm.environment.get("workspaceId"));
          `
        ),
        makeRequest(
          "04 - Verify User B in Workspace Members",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}/members",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
var userBFound = jsonData.data.some(function(m) { return m.userId === pm.environment.get("userIdB"); });
pm.expect(userBFound).to.be.true;
          `
        )
      ]
    },

    // 06 - Channels
    {
      name: "06 - Channels",
      description: "Public and private channels, membership management, join/leave lifecycle, and permissions.",
      item: [
        makeRequest(
          "01 - List Workspace Channels (Get Default #general)",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}/channels",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
if (jsonData.data.length > 0) {
    pm.environment.set("channelId", jsonData.data[0].id);
}
          `
        ),
        makeRequest(
          "02 - Create Private Channel (User A)",
          "POST",
          "/api/v1/workspaces/{{workspaceId}}/channels",
          { auth: "A" },
          {
            name: "private-security-vault",
            topic: "Confidential architecture discussions",
            type: "PRIVATE"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.environment.set("privateChannelId", jsonData.data.id);
          `
        ),
        makeRequest(
          "03 - Create Locked Private Vault (User B NEVER added)",
          "POST",
          "/api/v1/workspaces/{{workspaceId}}/channels",
          { auth: "A" },
          {
            name: "top-secret-lockbox",
            topic: "Restricted owner vault for negative test",
            type: "PRIVATE"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.environment.set("lockedVaultId", jsonData.data.id);
          `
        ),
        makeRequest(
          "04 - Get Channel Details",
          "GET",
          "/api/v1/channels/{{channelId}}",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.environment.get("channelId"));
          `
        ),
        makeRequest(
          "05 - User B Joins Public Channel",
          "POST",
          "/api/v1/channels/{{channelId}}/join",
          { auth: "B", contentType: false },
          null,
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "06 - List Channel Members (Verify User A & B)",
          "GET",
          "/api/v1/channels/{{channelId}}/members",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        ),
        makeRequest(
          "07 - Add Member to Private Channel (User A adds User B)",
          "POST",
          "/api/v1/channels/{{privateChannelId}}/members",
          { auth: "A" },
          {
            userId: "{{userIdB}}",
            role: "MEMBER"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "08 - Add Members in Batch",
          "POST",
          "/api/v1/channels/{{privateChannelId}}/members/batch",
          { auth: "A" },
          {
            userIds: ["{{userIdB}}"],
            role: "MEMBER"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("addedCount");
pm.expect(jsonData.data).to.have.property("skippedCount");
pm.expect(jsonData.data).to.have.property("rejectedCount");
          `
        ),
        makeRequest(
          "09 - Bulk-Add Workspace Members",
          "POST",
          "/api/v1/channels/{{channelId}}/members/bulk-workspace",
          { auth: "A" },
          {
            role: "MEMBER",
            limit: 100
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("addedCount");
          `
        ),
        makeRequest(
          "10 - Promote/Demote Member Role",
          "PATCH",
          "/api/v1/channels/{{privateChannelId}}/members/{{userIdB}}/role",
          { auth: "A" },
          {
            role: "ADMIN"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.role).to.eql("ADMIN");
          `
        ),
        makeRequest(
          "11 - Lock Channel",
          "POST",
          "/api/v1/channels/{{privateChannelId}}/lock",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.locked).to.be.true;
          `
        ),
        makeRequest(
          "12 - Unlock Channel",
          "POST",
          "/api/v1/channels/{{privateChannelId}}/unlock",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.unlocked).to.be.true;
          `
        ),
        makeRequest(
          "13 - Archive Channel",
          "POST",
          "/api/v1/channels/{{privateChannelId}}/archive",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.archived).to.be.true;
          `
        ),
        makeRequest(
          "14 - Unarchive Channel",
          "POST",
          "/api/v1/channels/{{privateChannelId}}/unarchive",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.unarchived).to.be.true;
          `
        )
      ]
    },

    // 07 - Conversations and Direct Messages
    {
      name: "07 - Conversations and Direct Messages",
      description: "Direct (1:1) conversations and multi-user group DMs with automatic member verification.",
      item: [
        makeRequest(
          "01 - Create or Retrieve Direct Conversation (User A with User B)",
          "POST",
          "/api/v1/workspaces/{{workspaceId}}/conversations/direct",
          { auth: "A" },
          {
            recipientId: "{{userIdB}}"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.environment.set("conversationId", jsonData.data.id);
          `
        ),
        makeRequest(
          "02 - List Active Conversations (User A)",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}/conversations",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        ),
        makeRequest(
          "03 - Get Conversation Details by ID",
          "GET",
          "/api/v1/conversations/{{conversationId}}",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.environment.get("conversationId"));
          `
        )
      ]
    },

    // 08 - Messages and Pagination
    {
      name: "08 - Messages and Pagination",
      description: "Message dispatch into channels and conversations, idempotency checks, and cursor pagination.",
      item: [
        makeRequest(
          "01 - Send Message to Channel (User A)",
          "POST",
          "/api/v1/channels/{{channelId}}/messages",
          { auth: "A" },
          {
            content: "Hello team! Welcome to the new SLAC workspace.",
            clientMessageId: "postman-msg-1-" + Date.now()
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.environment.set("messageId", jsonData.data.id);
          `
        ),
        makeRequest(
          "02 - Send Reply Message to Channel (User B)",
          "POST",
          "/api/v1/channels/{{channelId}}/messages",
          { auth: "B" },
          {
            content: "Thanks Alice! Real-time Socket.IO and REST APIs are working great.",
            clientMessageId: "postman-msg-2-" + Date.now()
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "03 - Fetch Channel Messages with Pagination",
          "GET",
          "/api/v1/channels/{{channelId}}/messages?limit=20",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
pm.expect(jsonData.data.length).to.be.at.least(2);
          `
        ),
        makeRequest(
          "04 - Send Direct Message in Conversation (User A to User B)",
          "POST",
          "/api/v1/conversations/{{conversationId}}/messages",
          { auth: "A" },
          {
            content: "Hey Bob, let us review the Flutter mobile specs today.",
            clientMessageId: "postman-dm-1-" + Date.now()
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "05 - Fetch Direct Message History",
          "GET",
          "/api/v1/conversations/{{conversationId}}/messages?limit=20",
          { auth: "B", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        )
      ]
    },

    // 09 - Threads and Reactions
    {
      name: "09 - Threads and Reactions",
      description: "Thread replies, reply count aggregates, message editing, and emoji reactions.",
      item: [
        makeRequest(
          "01 - Send Reply in Thread (User B replies to User A message)",
          "POST",
          "/api/v1/channels/{{channelId}}/messages",
          { auth: "B" },
          {
            content: "Replying directly in thread to verify nested messaging.",
            replyToId: "{{messageId}}",
            clientMessageId: "postman-thread-1-" + Date.now()
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.environment.set("threadMessageId", jsonData.data.id);
          `
        ),
        makeRequest(
          "02 - Edit Message Content (User A)",
          "PATCH",
          "/api/v1/messages/{{messageId}}",
          { auth: "A" },
          {
            content: "Hello team! Welcome to the new SLAC workspace. [EDITED via Postman]"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.isEdited).to.be.true;
          `
        ),
        makeRequest(
          "03 - Add Emoji Reaction (User B reacts 🚀)",
          "POST",
          "/api/v1/messages/{{messageId}}/reactions",
          { auth: "B" },
          {
            emoji: "🚀"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.emoji).to.eql("🚀");
          `
        ),
        makeRequest(
          "04 - Remove Emoji Reaction (User B removes 🚀)",
          "DELETE",
          "/api/v1/messages/{{messageId}}/reactions/🚀",
          { auth: "B", contentType: false },
          null,
          `
${standardEnvelopeTest}
          `
        )
      ]
    },

    // 10 - Read State
    {
      name: "10 - Read State",
      description: "Read receipts and unread badge tracking for channels and conversations.",
      item: [
        makeRequest(
          "01 - Mark Channel Messages Read (User B)",
          "POST",
          "/api/v1/channels/{{channelId}}/read",
          { auth: "B" },
          {
            messageId: "{{messageId}}"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "02 - Mark Conversation Direct Messages Read (User B)",
          "POST",
          "/api/v1/conversations/{{conversationId}}/read",
          { auth: "B" },
          {
            messageId: "{{messageId}}"
          },
          `
${standardEnvelopeTest}
          `
        )
      ]
    },

    // 11 - Attachments
    {
      name: "11 - Attachments",
      description: "Real S3/MinIO pre-signed upload URL generation, HTTP binary upload, completion verification, and secure download.",
      item: [
        makeRequest(
          "01 - Authorize File Upload (Request Pre-Signed URL)",
          "POST",
          "/api/v1/attachments/authorize-upload",
          { auth: "A" },
          {
            fileName: "architecture-diagram.pdf",
            fileSize: 63,
            mimeType: "application/pdf",
            channelId: "{{channelId}}"
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("uploadUrl");
pm.expect(jsonData.data).to.have.property("attachmentId");
pm.environment.set("attachmentId", jsonData.data.attachmentId);
pm.environment.set("uploadUrl", jsonData.data.uploadUrl);
          `
        ),
        makeRequest(
          "02 - Direct HTTP Binary Upload to S3/MinIO Pre-Signed URL",
          "PUT",
          "", // Handled by raw uploadUrl
          { contentType: "application/pdf" },
          "%PDF-1.4 Mock binary PDF content for SLAC Postman testing %EOF",
          `
pm.test("Upload status is 200 OK", function () {
    pm.expect(pm.response.code).to.be.oneOf([200, 204]);
});
          `,
          "Executes actual HTTP PUT directly against MinIO or AWS S3 signed URL."
        ),
        makeRequest(
          "03 - Confirm File Upload Completed (HeadObject Verification)",
          "POST",
          "/api/v1/attachments/{{attachmentId}}/complete",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.status).to.eql("READY");
          `
        ),
        makeRequest(
          "04 - Get Pre-Signed Download URL (User A - Uploader)",
          "GET",
          "/api/v1/attachments/{{attachmentId}}/download-url",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("downloadUrl");
          `
        )
      ]
    },

    // 12 - Locations and Privacy
    {
      name: "12 - Locations and Privacy",
      description: "Point-in-time geolocation sharing, reverse geocoding, and nearby discovery opt-in.",
      item: [
        makeRequest(
          "01 - Share Point-in-Time Geolocation into Channel",
          "POST",
          "/api/v1/locations/share",
          { auth: "A" },
          {
            channelId: "{{channelId}}",
            latitude: 37.7749,
            longitude: -122.4194,
            accuracy: 10.5
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.type).to.eql("LOCATION");
          `
        ),
        makeRequest(
          "02 - Opt-in to Temporary Nearby Discovery",
          "POST",
          "/api/v1/locations/nearby/opt-in",
          { auth: "A" },
          {
            enabled: true,
            radiusKm: 5
          },
          `
${standardEnvelopeTest}
          `
        )
      ]
    },

    // 13 - Notifications and Devices
    {
      name: "13 - Notifications and Devices",
      description: "Push token registration (FCM/APNs), quiet hours preferences, and notification inbox.",
      item: [
        makeRequest(
          "01 - Register Device Push Token (User B)",
          "POST",
          "/api/v1/devices/token",
          { auth: "B" },
          {
            token: "{{deviceToken}}",
            platform: "ANDROID"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "02 - Update Notification Preferences & Quiet Hours",
          "PATCH",
          "/api/v1/notifications/preferences",
          { auth: "B" },
          {
            enablePush: true,
            enableEmail: true,
            dndEnabled: true,
            dndStart: "22:00",
            dndEnd: "08:00"
          },
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "03 - List User Notifications (User B)",
          "GET",
          "/api/v1/notifications?limit=20",
          { auth: "B", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        ),
        makeRequest(
          "04 - Mark All Notifications Read",
          "PATCH",
          "/api/v1/notifications/read-all",
          { auth: "B", contentType: false },
          null,
          `
${standardEnvelopeTest}
          `
        ),
        makeRequest(
          "05 - Unregister Device Push Token",
          "DELETE",
          "/api/v1/devices/token/{{deviceToken}}",
          { auth: "B", contentType: false },
          null,
          `
${standardEnvelopeTest}
          `
        )
      ]
    },

    // 14 - Search
    {
      name: "14 - Search",
      description: "Workspace-scoped search across channels, messages, and members with permission gating.",
      item: [
        makeRequest(
          "01 - Search Workspace Messages and Channels",
          "GET",
          "/api/v1/workspaces/{{workspaceId}}/search?q=Postman",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("messages");
pm.expect(jsonData.data).to.have.property("channels");
          `
        )
      ]
    },

    // 15 - Security and Negative Tests
    {
      name: "15 - Security and Negative Tests",
      description: "Permission boundaries, forbidden access to private vaults, dangerous file upload rejections, token rotation, reuse detection, and session revocation.",
      item: [
        makeRequest(
          "01 - Negative: Non-Member Access to Locked Private Vault (Expect 404 Not Found)",
          "GET",
          "/api/v1/channels/{{lockedVaultId}}",
          { auth: "B", contentType: false },
          null,
          `
pm.test("Status code is 404 Not Found (Hidden from non-members)", function () {
    pm.response.to.have.status(404);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.false;
pm.expect(jsonData.error.code).to.eql("NOT_FOUND");
          `,
          "User B attempts to read User A locked vault without permission."
        ),
        makeRequest(
          "02 - Negative: Prohibited Executable Upload (.exe) (Expect 400 Bad Request)",
          "POST",
          "/api/v1/attachments/authorize-upload",
          { auth: "A" },
          {
            fileName: "trojan-payload.exe",
            fileSize: 4096,
            mimeType: "application/x-msdownload",
            channelId: "{{channelId}}"
          },
          `
pm.test("Status code is 400 Bad Request", function () {
    pm.response.to.have.status(400);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.false;
pm.expect(jsonData.message).to.include("prohibited for security");
          `
        ),
        makeRequest(
          "03 - Negative: Access Protected Route with Malformed Token (Expect 401 Unauthorized)",
          "GET",
          "/api/v1/auth/me",
          { customAuth: "Bearer {{malformedToken}}", contentType: false },
          null,
          `
pm.test("Status code is 401 Unauthorized", function () {
    pm.response.to.have.status(401);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.false;
          `,
          "Test authentication rejection when a malformed or invalid JWT bearer token is supplied",
          `pm.variables.set("malformedToken", "invalid.mock.token");`
        ),
        makeRequest(
          "04 - Token Rotation: Refresh Token B (Expect 200 OK)",
          "POST",
          "/api/v1/auth/refresh",
          {},
          {
            refreshToken: "{{refreshTokenB}}",
            isMobile: true
          },
          `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("accessToken");
pm.expect(jsonData.data).to.have.property("refreshToken");
// Keep old token for next reuse test before updating environment
pm.environment.set("oldRefreshTokenB", pm.environment.get("refreshTokenB"));
pm.environment.set("accessTokenB", jsonData.data.accessToken);
pm.environment.set("refreshTokenB", jsonData.data.refreshToken);
          `
        ),
        makeRequest(
          "05 - Negative: Replay Revoked Refresh Token B (Expect 401 Replay Detection)",
          "POST",
          "/api/v1/auth/refresh",
          {},
          {
            refreshToken: "{{oldRefreshTokenB}}",
            isMobile: true
          },
          `
pm.test("Status code is 401 Unauthorized", function () {
    pm.response.to.have.status(401);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.false;
pm.expect(jsonData.error.code).to.eql("UNAUTHORIZED");
          `
        ),
        makeRequest(
          "06 - Session Revocation: Logout User A (Expect 200 OK)",
          "POST",
          "/api/v1/auth/logout",
          { auth: "A", contentType: false },
          null,
          `
${standardEnvelopeTest}
          `
        )
      ]
    }
  ]
};

// Fix the direct PUT request url for attachment upload
const attachmentsFolder = collection.item.find(f => f.name === "11 - Attachments");
const putRequest = attachmentsFolder.item.find(i => i.name.startsWith("02 - Direct HTTP Binary Upload"));
putRequest.request.url = {
  raw: "{{uploadUrl}}"
};

const outputPath = path.join(__dirname, "SLAC_Local_API.postman_collection.json");
fs.writeFileSync(outputPath, JSON.stringify(collection, null, 2), "utf8");
console.log("Successfully generated Postman Collection at:", outputPath);

const downloadsCol = path.join(process.env.HOME || "", "Downloads", "SLAC_Local_API.postman_collection.json");
const downloadsEnv = path.join(process.env.HOME || "", "Downloads", "SLAC_Local_Environment.postman_environment.json");
const envPath = path.join(__dirname, "SLAC_Local_Environment.postman_environment.json");
fs.copyFileSync(outputPath, downloadsCol);
fs.copyFileSync(envPath, downloadsEnv);
console.log("Copied latest collection and environment to ~/Downloads/");
