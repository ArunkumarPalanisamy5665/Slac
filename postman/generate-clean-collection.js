/**
 * SLAC Professional Clean API Collection Generator
 * 
 * Generates an enterprise-standard Postman Collection with:
 * - Real, concrete sample parameters in every request body (no {{userEmail}} / {{userPassword}} in payloads)
 * - Clean, short, standardized endpoint names
 * - Automatic collection & environment variable capture in test scripts
 * - Collection-level variable fallback (works even if "No Environment" is selected)
 * - Collection-level Bearer Token inheritance (public endpoints use noauth)
 */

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

function makeRequest(name, method, urlPath, options = {}) {
  const {
    isPublic = false,
    contentType = "application/json",
    body = null,
    testScript = standardEnvelopeTest,
    desc = "",
    preScript = null
  } = options;

  const headerArr = [];
  if (contentType) {
    headerArr.push({ key: "Content-Type", value: contentType, type: "text" });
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

  if (isPublic) {
    req.request.auth = { type: "noauth" };
  }

  if (body) {
    req.request.body = {
      mode: "raw",
      raw: typeof body === "string" ? body : JSON.stringify(body, null, 2),
      options: {
        raw: {
          language: "json"
        }
      }
    };
  }

  req.event = [];
  if (preScript) {
    req.event.push({
      listen: "prerequest",
      script: {
        exec: preScript.trim().split("\n"),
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
    _postman_id: "b7ba5596-0fdc-4c47-9246-3483d538bc07",
    name: "SLAC API Collection",
    description: "Official, clean Postman API Collection for the SLAC real-time collaboration backend. Features concrete sample parameters in every request and dynamic token persistence across requests.",
    schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
  },
  auth: {
    type: "bearer",
    bearer: [
      {
        key: "token",
        value: "{{accessToken}}",
        type: "string"
      }
    ]
  },
  variable: [
    { key: "baseUrl", value: "http://localhost:3000", type: "string" },
    { key: "accessToken", value: "", type: "string" },
    { key: "refreshToken", value: "", type: "string" },
    { key: "userId", value: "", type: "string" },
    { key: "workspaceId", value: "", type: "string" },
    { key: "channelId", value: "", type: "string" },
    { key: "conversationId", value: "", type: "string" },
    { key: "messageId", value: "", type: "string" },
    { key: "invitationToken", value: "", type: "string" },
    { key: "invitationId", value: "", type: "string" },
    { key: "targetUserId", value: "", type: "string" },
    { key: "attachmentId", value: "", type: "string" },
    { key: "uploadUrl", value: "", type: "string" },
    { key: "resetToken", value: "", type: "string" },
    { key: "deviceToken", value: "fcm_mock_device_token_sample_12345", type: "string" },
    { key: "deviceId", value: "", type: "string" },
    { key: "deviceName", value: "iPhone 15 Pro, iOS 18", type: "string" }
  ],
  item: [
    // 01 - Health
    {
      name: "01 - Health",
      description: "Service and database health probes.",
      item: [
        makeRequest("Liveness Probe", "GET", "/api/v1/health", {
          isPublic: true,
          contentType: false,
          desc: "Basic liveness check verifying the HTTP server is responsive.",
          testScript: `
pm.test("Status is 200 OK", function () {
    pm.response.to.have.status(200);
});
var jsonData = pm.response.json();
pm.expect(jsonData.data.status).to.eql("ok");
          `
        }),
        makeRequest("Readiness Probe", "GET", "/api/v1/health/ready", {
          isPublic: true,
          contentType: false,
          desc: "Readiness check verifying database connectivity.",
          testScript: `
pm.test("Status is 200 OK", function () {
    pm.response.to.have.status(200);
});
var jsonData = pm.response.json();
pm.expect(jsonData.data.status).to.eql("ok");
pm.expect(jsonData.data.database).to.eql("connected");
          `
        })
      ]
    },

    // 02 - Authentication
    {
      name: "02 - Authentication",
      description: "User registration, authentication, token rotation, and password management.",
      item: [
        makeRequest("Register", "POST", "/api/v1/auth/register", {
          isPublic: true,
          desc: "Register a new user account with sample credentials.",
          body: {
            email: "alex.developer@example.com",
            password: "Password123!",
            displayName: "Alex Developer"
          },
          testScript: `
pm.test("Registration successful (200 or 201)", function () {
    pm.expect(pm.response.code).to.be.oneOf([200, 201]);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.true;
if (jsonData.data && jsonData.data.id) {
    pm.collectionVariables.set("userId", jsonData.data.id);
    pm.environment.set("userId", jsonData.data.id);
}
          `
        }),

        makeRequest("Login (Web - Cookie Session)", "POST", "/api/v1/auth/login", {
          isPublic: true,
          desc: "Web Login: Sets HttpOnly refresh token cookie and returns accessToken in response body.",
          body: {
            email: "alex.developer@example.com",
            password: "Password123!",
            isMobile: false
          },
          testScript: `
pm.test("Login successful (200 OK)", function () {
    pm.response.to.have.status(200);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.true;
if (jsonData.data) {
    if (jsonData.data.accessToken) {
        pm.collectionVariables.set("accessToken", jsonData.data.accessToken);
        pm.environment.set("accessToken", jsonData.data.accessToken);
    }
    if (jsonData.data.user && jsonData.data.user.id) {
        pm.collectionVariables.set("userId", jsonData.data.user.id);
        pm.environment.set("userId", jsonData.data.user.id);
    }
}
          `
        }),

        makeRequest("Login (Mobile - Flutter App)", "POST", "/api/v1/auth/login", {
          isPublic: true,
          desc: "Mobile Login (Flutter/iOS/Android): Returns both accessToken AND refreshToken in response body (data.refreshToken) for Flutter Secure Storage.",
          body: {
            email: "alex.developer@example.com",
            password: "Password123!",
            isMobile: true,
            deviceInfo: "iPhone 15 Pro, iOS 18"
          },
          testScript: `
pm.test("Login successful (200 OK)", function () {
    pm.response.to.have.status(200);
});
var jsonData = pm.response.json();
pm.expect(jsonData.success).to.be.true;
if (jsonData.data) {
    if (jsonData.data.accessToken) {
        pm.collectionVariables.set("accessToken", jsonData.data.accessToken);
        pm.environment.set("accessToken", jsonData.data.accessToken);
    }
    if (jsonData.data.refreshToken) {
        pm.collectionVariables.set("refreshToken", jsonData.data.refreshToken);
        pm.environment.set("refreshToken", jsonData.data.refreshToken);
    }
    if (jsonData.data.user && jsonData.data.user.id) {
        pm.collectionVariables.set("userId", jsonData.data.user.id);
        pm.environment.set("userId", jsonData.data.user.id);
    }
}
          `
        }),

        makeRequest("Get Current Session", "GET", "/api/v1/auth/me", {
          contentType: false,
          desc: "Retrieve the authenticated user's profile and active workspace memberships (works for both Web and Mobile).",
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.expect(jsonData.data).to.have.property("email");
          `
        }),

        makeRequest("Get Active Sessions & Device Names", "GET", "/api/v1/auth/sessions", {
          contentType: false,
          desc: "List active login sessions across Web and Mobile with device names (deviceInfo) and session IDs.",
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
if (jsonData.data.length > 0) {
    pm.expect(jsonData.data[0]).to.have.property("id");
    pm.expect(jsonData.data[0]).to.have.property("deviceInfo");
    if (jsonData.data[0].deviceInfo) {
        pm.collectionVariables.set("deviceName", jsonData.data[0].deviceInfo);
        pm.environment.set("deviceName", jsonData.data[0].deviceInfo);
    }
}
          `
        }),

        makeRequest("Refresh Token (Web - Cookie)", "POST", "/api/v1/auth/refresh", {
          isPublic: true,
          desc: "Web Token Refresh: Reads refresh token from HttpOnly cookie and rotates access token.",
          body: {
            isMobile: false
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.accessToken) {
    pm.collectionVariables.set("accessToken", jsonData.data.accessToken);
    pm.environment.set("accessToken", jsonData.data.accessToken);
}
          `
        }),

        makeRequest("Refresh Token (Mobile - Body)", "POST", "/api/v1/auth/refresh", {
          isPublic: true,
          desc: "Mobile Token Refresh: Sends stored refreshToken in body and receives rotated tokens directly in response body.",
          body: {
            refreshToken: "sample_mobile_refresh_token_here",
            isMobile: true
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data) {
    if (jsonData.data.accessToken) {
        pm.collectionVariables.set("accessToken", jsonData.data.accessToken);
        pm.environment.set("accessToken", jsonData.data.accessToken);
    }
    if (jsonData.data.refreshToken) {
        pm.collectionVariables.set("refreshToken", jsonData.data.refreshToken);
        pm.environment.set("refreshToken", jsonData.data.refreshToken);
    }
}
          `
        }),

        makeRequest("Forgot Password", "POST", "/api/v1/auth/forgot-password", {
          isPublic: true,
          desc: "Request a password reset token.",
          body: {
            email: "alex.developer@example.com"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.resetToken) {
    pm.collectionVariables.set("resetToken", jsonData.data.resetToken);
    pm.environment.set("resetToken", jsonData.data.resetToken);
}
          `
        }),

        makeRequest("Reset Password", "POST", "/api/v1/auth/reset-password", {
          isPublic: true,
          desc: "Complete password reset using a reset token.",
          body: {
            token: "sample-reset-token-uuid-12345",
            newPassword: "NewSecurePassword123!"
          },
          testScript: `
${standardEnvelopeTest}
          `
        }),

        makeRequest("Change Password", "POST", "/api/v1/auth/change-password", {
          desc: "Change password for the currently authenticated session.",
          body: {
            currentPassword: "Password123!",
            newPassword: "NewSecurePassword123!"
          },
          testScript: `
${standardEnvelopeTest}
          `
        }),

        makeRequest("Logout", "POST", "/api/v1/auth/logout", {
          contentType: false,
          desc: "Revoke active refresh tokens and clear HTTP cookies.",
          testScript: `
pm.test("Logout successful", function () {
    pm.expect(pm.response.code).to.be.oneOf([200, 204]);
});
          `
        }),

        makeRequest("Deactivate Account", "POST", "/api/v1/auth/deactivate", {
          desc: "Deactivate user account.",
          body: {
            password: "Password123!"
          },
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 03 - Users
    {
      name: "03 - Users",
      description: "User profiles, preferences, presence privacy, and user search.",
      item: [
        makeRequest("Get My Profile", "GET", "/api/v1/users/profile", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("displayName");
          `
        }),
        makeRequest("Update Profile", "PATCH", "/api/v1/users/profile", {
          body: {
            displayName: "Alex Lead Engineer",
            statusText: "Building real-time messaging 🚀",
            avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.displayName).to.eql("Alex Lead Engineer");
          `
        }),
        makeRequest("Update Privacy Settings", "PATCH", "/api/v1/users/privacy", {
          body: {
            showOnlinePresence: true,
            showLastSeen: true,
            showReadReceipts: true,
            allowNearbyDiscovery: false
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.showOnlinePresence).to.be.true;
          `
        }),
        makeRequest("Search Users", "GET", "/api/v1/users/search?q=Alex", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        })
      ]
    },

    // 04 - Workspaces
    {
      name: "04 - Workspaces",
      description: "Workspace creation, settings, and member administration.",
      item: [
        makeRequest("Create Workspace", "POST", "/api/v1/workspaces", {
          body: {
            name: "Acme Engineering",
            slug: "acme-engineering"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.collectionVariables.set("workspaceId", jsonData.data.id);
pm.environment.set("workspaceId", jsonData.data.id);
          `
        }),
        makeRequest("List Workspaces", "GET", "/api/v1/workspaces", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Get Workspace Details", "GET", "/api/v1/workspaces/{{workspaceId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.variables.get("workspaceId"));
          `
        }),
        makeRequest("Update Workspace", "PATCH", "/api/v1/workspaces/{{workspaceId}}", {
          body: {
            name: "Acme Global Engineering",
            description: "Primary engineering and product organization workspace"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.name).to.eql("Acme Global Engineering");
          `
        }),
        makeRequest("List Workspace Members", "GET", "/api/v1/workspaces/{{workspaceId}}/members", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Update Member Role", "PATCH", "/api/v1/workspaces/{{workspaceId}}/members/{{targetUserId}}", {
          body: {
            role: "ADMIN"
          },
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("Remove Workspace Member", "DELETE", "/api/v1/workspaces/{{workspaceId}}/members/{{targetUserId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 05 - Invitations
    {
      name: "05 - Invitations",
      description: "Invite teammates to workspaces via email or shareable tokens.",
      item: [
        makeRequest("Create Invitation", "POST", "/api/v1/workspaces/{{workspaceId}}/invitations", {
          body: {
            email: "sarah.connor@example.com",
            role: "MEMBER"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("token");
pm.collectionVariables.set("invitationToken", jsonData.data.token);
pm.environment.set("invitationToken", jsonData.data.token);
if (jsonData.data.id) {
    pm.collectionVariables.set("invitationId", jsonData.data.id);
    pm.environment.set("invitationId", jsonData.data.id);
}
          `
        }),
        makeRequest("List Pending Invitations", "GET", "/api/v1/workspaces/{{workspaceId}}/invitations", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Accept Invitation", "POST", "/api/v1/invitations/accept", {
          body: {
            token: "sample-workspace-invite-token-12345"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("workspace");
          `
        }),
        makeRequest("Revoke Invitation", "DELETE", "/api/v1/workspaces/{{workspaceId}}/invitations/{{invitationId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 06 - Channels
    {
      name: "06 - Channels",
      description: "Public and private channel management, membership, and permissions.",
      item: [
        makeRequest("List Channels", "GET", "/api/v1/workspaces/{{workspaceId}}/channels", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
if (jsonData.data.length > 0 && !pm.variables.get("channelId")) {
    pm.collectionVariables.set("channelId", jsonData.data[0].id);
    pm.environment.set("channelId", jsonData.data[0].id);
}
          `
        }),
        makeRequest("Create Public Channel", "POST", "/api/v1/workspaces/{{workspaceId}}/channels", {
          body: {
            name: "general",
            description: "Company-wide official announcements and general chat",
            topic: "Welcome to Acme Corp! Say hello.",
            isPrivate: false
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.collectionVariables.set("channelId", jsonData.data.id);
pm.environment.set("channelId", jsonData.data.id);
          `
        }),
        makeRequest("Create Private Channel", "POST", "/api/v1/workspaces/{{workspaceId}}/channels", {
          body: {
            name: "secret-vault",
            description: "Restricted private discussion for leads",
            isPrivate: true
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
          `
        }),
        makeRequest("Get Channel Details", "GET", "/api/v1/channels/{{channelId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.variables.get("channelId"));
          `
        }),
        makeRequest("Update Channel", "PATCH", "/api/v1/channels/{{channelId}}", {
          body: {
            topic: "Engineering Sprint Planning & Roadmaps",
            description: "Updated channel description for engineering discussions"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.topic).to.eql("Engineering Sprint Planning & Roadmaps");
          `
        }),
        makeRequest("Join Channel", "POST", "/api/v1/channels/{{channelId}}/join", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("Leave Channel", "POST", "/api/v1/channels/{{channelId}}/leave", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("List Channel Members", "GET", "/api/v1/channels/{{channelId}}/members", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Add Member to Channel", "POST", "/api/v1/channels/{{channelId}}/members", {
          body: {
            userId: "b03f8a7a-3125-4fc9-8840-8c6796df4a9c",
            role: "MEMBER"
          },
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("Add Members in Batch", "POST", "/api/v1/channels/{{channelId}}/members/batch", {
          body: {
            userIds: ["2f784aab-0379-46fa-91f0-01aeef9e7bb2", "b03f8a7a-3125-4fc9-8840-8c6796df4a9c"],
            role: "MEMBER"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("addedCount");
pm.expect(jsonData.data).to.have.property("skippedCount");
pm.expect(jsonData.data).to.have.property("rejectedCount");
          `
        }),
        makeRequest("Bulk-Add Workspace Members", "POST", "/api/v1/channels/{{channelId}}/members/bulk-workspace", {
          body: {
            role: "MEMBER",
            limit: 100
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("addedCount");
          `
        }),
        makeRequest("Update Member Role", "PATCH", "/api/v1/channels/{{channelId}}/members/{{targetUserId}}/role", {
          body: {
            role: "ADMIN"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.role).to.eql("ADMIN");
          `
        }),
        makeRequest("Remove Member from Channel", "DELETE", "/api/v1/channels/{{channelId}}/members/{{targetUserId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("Archive Channel", "POST", "/api/v1/channels/{{channelId}}/archive", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.archived).to.be.true;
          `
        }),
        makeRequest("Unarchive Channel", "POST", "/api/v1/channels/{{channelId}}/unarchive", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.unarchived).to.be.true;
          `
        }),
        makeRequest("Lock Channel", "POST", "/api/v1/channels/{{channelId}}/lock", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.locked).to.be.true;
          `
        }),
        makeRequest("Unlock Channel", "POST", "/api/v1/channels/{{channelId}}/unlock", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.unlocked).to.be.true;
          `
        }),
        makeRequest("Delete Channel (Soft Delete)", "DELETE", "/api/v1/channels/{{channelId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.deleted).to.be.true;
          `
        })
      ]
    },

    // 07 - Conversations
    {
      name: "07 - Conversations",
      description: "Direct messages and multi-user group conversations.",
      item: [
        makeRequest("Create or Get Direct Conversation", "POST", "/api/v1/workspaces/{{workspaceId}}/conversations/direct", {
          desc: "Start or retrieve a 1-on-1 private Direct Message (DM) conversation with another workspace user.",
          body: {
            recipientId: "b03f8a7a-3125-4fc9-8840-8c6796df4a9c"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.collectionVariables.set("conversationId", jsonData.data.id);
pm.environment.set("conversationId", jsonData.data.id);
          `
        }),
        makeRequest("Create Group Conversation", "POST", "/api/v1/workspaces/{{workspaceId}}/conversations/group", {
          desc: "Start a multi-user group direct message conversation.",
          body: {
            name: "Project Alpha Squad",
            memberIds: [
              "b03f8a7a-3125-4fc9-8840-8c6796df4a9c"
            ]
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
          `
        }),
        makeRequest("List Active Conversations", "GET", "/api/v1/workspaces/{{workspaceId}}/conversations", {
          contentType: false,
          desc: "List all direct messages and group conversations the current user is part of within this workspace.",
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Get Conversation Details", "GET", "/api/v1/conversations/{{conversationId}}", {
          contentType: false,
          desc: "Get conversation metadata and participant list.",
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.id).to.eql(pm.variables.get("conversationId"));
          `
        })
      ]
    },

    // 08 - Messages
    {
      name: "08 - Messages",
      description: "Rich channel messaging, direct messaging, edits, and deletions.",
      item: [
        makeRequest("Send Channel Message", "POST", "/api/v1/channels/{{channelId}}/messages", {
          body: {
            content: "Hello everyone! Welcome to our new Slack-like workspace. 🚀"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
pm.collectionVariables.set("messageId", jsonData.data.id);
pm.environment.set("messageId", jsonData.data.id);
          `
        }),
        makeRequest("Get Channel Messages", "GET", "/api/v1/channels/{{channelId}}/messages?limit=30", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Send Direct Message", "POST", "/api/v1/conversations/{{conversationId}}/messages", {
          body: {
            content: "Hey, are you free for a quick sync?"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
          `
        }),
        makeRequest("Get Direct Messages", "GET", "/api/v1/conversations/{{conversationId}}/messages?limit=30", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Edit Message", "PATCH", "/api/v1/messages/{{messageId}}", {
          body: {
            content: "Hello everyone! Welcome to our updated Slack-like workspace! (edited) 🌟"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.isEdited).to.be.true;
          `
        }),
        makeRequest("Delete Message", "DELETE", "/api/v1/messages/{{messageId}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 09 - Threads & Reactions
    {
      name: "09 - Threads & Reactions",
      description: "Message threads, replies, and emoji reactions.",
      item: [
        makeRequest("Send Thread Reply", "POST", "/api/v1/messages/{{messageId}}/thread", {
          body: {
            content: "Replying to this message in a thread! 💬"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("id");
          `
        }),
        makeRequest("Get Thread Replies", "GET", "/api/v1/messages/{{messageId}}/thread", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("replies");
          `
        }),
        makeRequest("Add Emoji Reaction", "POST", "/api/v1/messages/{{messageId}}/reactions", {
          body: {
            emoji: "🚀"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.emoji).to.eql("🚀");
          `
        }),
        makeRequest("Remove Emoji Reaction", "DELETE", "/api/v1/messages/{{messageId}}/reactions/🚀", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 10 - Read Receipts
    {
      name: "10 - Read Receipts",
      description: "Mark channel and conversation messages as read with unread counts.",
      item: [
        makeRequest("Mark Channel as Read", "POST", "/api/v1/channels/{{channelId}}/read", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("Mark Conversation as Read", "POST", "/api/v1/conversations/{{conversationId}}/read", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 11 - Attachments
    {
      name: "11 - Attachments",
      description: "S3 / MinIO pre-signed file uploads, authorization checks, and secure downloads.",
      item: [
        makeRequest("Request Pre-Signed Upload URL", "POST", "/api/v1/attachments/upload-url", {
          body: {
            workspaceId: "c1a2b3c4-d5e6-7890-abcd-ef1234567890",
            channelId: "d1a2b3c4-d5e6-7890-abcd-ef1234567890",
            filename: "architecture-design.png",
            mimeType: "image/png",
            sizeBytes: 1048576
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("uploadUrl");
pm.expect(jsonData.data).to.have.property("attachmentId");
pm.collectionVariables.set("uploadUrl", jsonData.data.uploadUrl);
pm.collectionVariables.set("attachmentId", jsonData.data.attachmentId);
pm.environment.set("uploadUrl", jsonData.data.uploadUrl);
pm.environment.set("attachmentId", jsonData.data.attachmentId);
          `
        }),
        {
          name: "Upload Binary to Storage (S3/MinIO)",
          request: {
            method: "PUT",
            header: [
              {
                key: "Content-Type",
                value: "image/png",
                type: "text"
              }
            ],
            body: {
              mode: "raw",
              raw: "MOCK_PNG_IMAGE_BINARY_DATA_STREAM"
            },
            url: {
              raw: "{{uploadUrl}}"
            },
            auth: { type: "noauth" }
          },
          event: [
            {
              listen: "test",
              script: {
                exec: [
                  "pm.test('Upload status is 200 OK', function () {",
                  "    pm.response.to.have.status(200);",
                  "});"
                ],
                type: "text/javascript"
              }
            }
          ]
        },
        makeRequest("Confirm Upload Completed", "POST", "/api/v1/attachments/confirm", {
          body: {
            attachmentId: "f1a2b3c4-d5e6-7890-abcd-ef1234567890"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.status).to.eql("AVAILABLE");
          `
        }),
        makeRequest("Get Pre-Signed Download URL", "GET", "/api/v1/attachments/{{attachmentId}}/download-url", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("downloadUrl");
          `
        })
      ]
    },

    // 12 - Locations & Presence
    {
      name: "12 - Locations & Presence",
      description: "Point-in-time location sharing and privacy-preserving nearby discovery.",
      item: [
        makeRequest("Share Location", "POST", "/api/v1/locations/share", {
          body: {
            channelId: "d1a2b3c4-d5e6-7890-abcd-ef1234567890",
            latitude: 37.7749,
            longitude: -122.4194,
            accuracy: 10.5
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.type).to.eql("LOCATION");
          `
        }),
        makeRequest("Opt-in Nearby Discovery", "POST", "/api/v1/locations/nearby/opt-in", {
          body: {
            enabled: true,
            latitude: 37.7749,
            longitude: -122.4194,
            radiusMeters: 5000
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data.allowNearbyDiscovery).to.be.true;
          `
        })
      ]
    },

    // 13 - Devices & Notifications
    {
      name: "13 - Devices & Notifications",
      description: "Push notification tokens, notification inbox, and quiet hours.",
      item: [
        makeRequest("Register Device Push Token (Mobile - Android FCM)", "POST", "/api/v1/devices/tokens", {
          desc: "Mobile FCM: Register Firebase Cloud Messaging push token for Android device.",
          body: {
            token: "fcm_mock_device_push_token_android_12345",
            platform: "ANDROID"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.id) {
    pm.collectionVariables.set("deviceId", jsonData.data.id);
    pm.environment.set("deviceId", jsonData.data.id);
}
          `
        }),
        makeRequest("Register Device Push Token (Mobile - iOS APNS)", "POST", "/api/v1/devices/tokens", {
          desc: "Mobile APNS: Register Apple Push Notification service token for iOS device.",
          body: {
            token: "apns_mock_device_push_token_ios_67890",
            platform: "IOS"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.id) {
    pm.collectionVariables.set("deviceId", jsonData.data.id);
    pm.environment.set("deviceId", jsonData.data.id);
}
          `
        }),
        makeRequest("Register Device Push Token (Web Browser Push)", "POST", "/api/v1/devices/tokens", {
          desc: "Web Push: Register browser PushSubscription token.",
          body: {
            token: "web_push_subscription_token_sample_abc123",
            platform: "WEB"
          },
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
if (jsonData.data && jsonData.data.id) {
    pm.collectionVariables.set("deviceId", jsonData.data.id);
    pm.environment.set("deviceId", jsonData.data.id);
}
          `
        }),
        makeRequest("List Registered Devices & Device IDs", "GET", "/api/v1/devices", {
          contentType: false,
          desc: "Retrieve all push-registered devices for the current user, returning device ID, platform, and last active timestamp.",
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
if (jsonData.data.length > 0 && jsonData.data[0].id) {
    pm.collectionVariables.set("deviceId", jsonData.data[0].id);
    pm.environment.set("deviceId", jsonData.data[0].id);
}
          `
        }),
        makeRequest("Unregister Device Push Token", "DELETE", "/api/v1/devices/tokens/{{deviceToken}}", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("List Notifications", "GET", "/api/v1/notifications", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(Array.isArray(jsonData.data)).to.be.true;
          `
        }),
        makeRequest("Mark All Notifications Read", "PATCH", "/api/v1/notifications/read-all", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
          `
        }),
        makeRequest("Update Notification Preferences", "PATCH", "/api/v1/notifications/preferences", {
          body: {
            enablePush: true,
            enableEmail: true,
            dndEnabled: false
          },
          testScript: `
${standardEnvelopeTest}
          `
        })
      ]
    },

    // 14 - Search
    {
      name: "14 - Search",
      description: "Full-text search across messages, channels, and members within a workspace.",
      item: [
        makeRequest("Search Workspace", "GET", "/api/v1/workspaces/{{workspaceId}}/search?q=project", {
          contentType: false,
          testScript: `
${standardEnvelopeTest}
var jsonData = pm.response.json();
pm.expect(jsonData.data).to.have.property("messages");
          `
        })
      ]
    }
  ]
};

// Write output files
const outPath = path.join(__dirname, "SLAC_API.postman_collection.json");
const legacyPath = path.join(__dirname, "SLAC_Local_API.postman_collection.json");
const downloadsPath = path.join(process.env.HOME, "Downloads", "SLAC_API.postman_collection.json");
const downloadsLegacyPath = path.join(process.env.HOME, "Downloads", "SLAC_Local_API.postman_collection.json");

const jsonStr = JSON.stringify(collection, null, 2);

fs.writeFileSync(outPath, jsonStr, "utf8");
fs.writeFileSync(legacyPath, jsonStr, "utf8");
fs.writeFileSync(downloadsPath, jsonStr, "utf8");
fs.writeFileSync(downloadsLegacyPath, jsonStr, "utf8");

console.log("=======================================================");
console.log("Successfully generated clean SLAC Postman Collection with REAL sample params!");
console.log(`Saved to: ${outPath}`);
console.log(`Copied to: ${downloadsPath}`);
console.log("=======================================================");
