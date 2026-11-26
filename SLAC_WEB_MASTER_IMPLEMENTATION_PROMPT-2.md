# SLAC Web Application --- Master Implementation Prompt

Copy the prompt below into your coding agent. It is designed to complete
the existing SLAC web application, not merely produce another plan.

## MASTER PROMPT

You are the senior engineer responsible for completing the existing
**SLAC Slack-like web application** end to end. Work directly in the
existing repository. Deliver a working, polished, tested, deployable
application---not just a plan or report.

### Non-negotiable rules

1.  **Web only. Do not start, generate, or modify Flutter/mobile code.**
2.  Inspect the actual repository, current `git status`, package
    manager, Next.js app, routes, dependencies, tests, backend and
    contracts before editing. Preserve unrelated user changes.
3.  Treat `PROJECT_SPEC.md`, `API_CONTRACT.md`, `API_INVENTORY.md`,
    `SOCKET_EVENTS.md`, actual source code and tests as the source of
    truth. Do not invent endpoints, events, payload fields, roles or
    behavior.
4.  Keep the existing **Next.js + React + TypeScript** web stack and
    existing NestJS backend. Do not migrate frameworks or rewrite
    working modules without a demonstrated reason.
5.  Do not stop after an audit or plan. Audit briefly, then implement
    the missing work in the same run, feature by feature, until complete
    or blocked by a genuine external dependency.
6.  Do not ask for approval between normal implementation steps. Make
    reasonable decisions consistent with the repo and spec. Ask only if
    an irreversible decision or unavailable credential genuinely blocks
    progress.
7.  Avoid unnecessary boilerplate, duplicate clients, speculative
    abstractions, broad rewrites, unused packages, fake data,
    placeholder screens, dead controls and TODO-only implementations.
8.  Never claim a feature or test is complete unless it was actually
    implemented and verified. Never weaken tests just to make them pass.
9.  Keep secrets out of source code and logs. Use environment variables
    and update `.env.example` with variable names/placeholders only.
10. If time or context is limited, prioritize complete end-to-end core
    workflows over shallow implementations of optional features.
11. **Minimize boilerplate aggressively.** Do not create files, folders,
    classes, hooks, wrappers, interfaces, utilities, abstractions or
    packages unless a concrete current requirement needs them. Every new
    file must have a clear responsibility and actual usage.
12. **Analyze before coding.** Search for existing components, API
    functions, types, hooks and utilities before adding alternatives.
    Reuse or extend working code instead of duplicating it.
13. **No speculative architecture.** Do not create generic frameworks,
    base classes, factories, repository wrappers, multiple state stores
    or "future-proof" abstractions without a demonstrated benefit for
    current requirements.
14. **Prefer the simplest complete solution.** Use the fewest files and
    dependencies that preserve clarity, security, testability and
    maintainability. Optimize for low complexity, not merely fewer
    lines.
15. **Avoid analysis waste.** Do one focused repository analysis, make a
    short implementation checklist, then execute it. Do not repeatedly
    re-audit unchanged files, produce lengthy planning documents or
    narrate routine actions. Reinspect only when new evidence or a
    failure requires it.
16. **Do not create unwanted code.** Before adding anything, determine
    whether the specification requires it, whether existing code already
    solves it, and whether the application will actually use it. If not,
    do not add it.
17. **Keep changes scoped.** Make targeted edits. Do not reformat or
    rewrite unrelated files. Verify that changes do not regress existing
    features.
18. **Report facts, not promises.** State what was changed and tested,
    and list only real remaining blockers. Do not claim "perfect" or
    "zero issues" without evidence.

### Architecture

Keep the current structure if it is already sound. Otherwise, organize
by feature, adapted to the existing project:

-   `app/`: routes, layouts, loading/error/not-found states
-   `features/`: auth, workspaces, channels, messages, conversations,
    attachments, search, notifications, profile/settings
-   `components/ui/`: reusable accessible UI primitives
-   `components/layout/`: app shell, sidebar, header and panels
-   `lib/api/`: one configured HTTP client, response/error handling
-   `lib/socket/`: one managed Socket.IO lifecycle and event
    subscriptions
-   `lib/auth/`: session and route-protection utilities
-   `lib/validation/`, `lib/utils/`, `types/`

Rules: - **Minimum necessary code is a hard requirement.** Reuse
existing code before creating new files. Do not create a separate file
just to wrap a one-line function unless it improves a real boundary or
is reused. - Do not split every small function into its own file; keep
closely related small logic together and extract only when it improves
reuse, testability or readability. - Do not add duplicate types when API
types already exist. - Do not add a dependency for functionality already
covered by an installed package or a small amount of clear code. - UI
components must not each create their own raw HTTP client. Use feature
API functions/hooks backed by shared infrastructure. - Centralize
session handling, error normalization and unauthorized-session
behavior. - Follow the documented web authentication contract. Prefer
HTTP-only cookies if supported; never expose refresh tokens or server
secrets in browser storage. - Use the existing response envelope and
error format. - Keep server-only code/secrets out of client bundles. -
Use one Socket.IO manager, clean listener registration, safe
reconnection, duplicate-event protection and REST resynchronization
after missed events. - Backend authorization remains authoritative;
client checks are only UX. - Reuse the project's existing
state/data-fetching libraries. Add dependencies only when necessary. -
All screens must handle loading, empty, error, offline,
permission-denied and retry states where relevant.

### Required product modules

Implement every feature required by the existing SLAC specification and
supported by actual backend contracts. If a UI feature has no backend
contract, do not fake it; record the exact missing dependency and
continue with supported work.

#### 1. Authentication and account

-   Registration, login, logout and session hydration
-   Protected routes, session expiry and safe redirects
-   Password change/reset and account deactivation where APIs exist
-   Profile, avatar, bio and status where supported
-   Clear validation and server-error messages

#### 2. Workspaces and members

-   List/select/create workspaces
-   Workspace details, update/archive and ownership transfer where
    supported
-   Member listing, roles, add/remove and self-leave
-   Email invitations: create, list, accept and revoke
-   Respect workspace roles and permission errors

#### 3. Channels

-   Discover and view public/private channels
-   Create, update, join and leave
-   List/manage members and channel roles
-   Add individual, batch or bulk members where supported
-   Lock/unlock, archive/unarchive and delete where supported
-   Hide inaccessible private and deleted channels
-   Reflect locked/archived state and prevent unavailable actions

#### 4. Messaging and threads

-   Channel message history and sending
-   Edit/delete messages according to authorization
-   Thread replies and reply counts
-   Add/remove emoji reactions
-   Read state and unread indicators where supported
-   Pagination, stable scroll behavior and message composer states
-   Use documented client message IDs for retry deduplication
-   Reconcile REST responses and socket events without duplicate
    messages

#### 5. Direct and group conversations

-   List/open/create one-to-one conversations
-   Create group conversations
-   View/manage participants and group roles where supported
-   Send/edit/delete messages according to the contract
-   Handle unread state and permission failures

#### 6. Real-time Socket.IO

-   Use documented handshake authentication
-   Join/leave only authorized channel and conversation rooms
-   Handle new/edit/delete message, reactions, typing, presence and
    membership events defined in `SOCKET_EVENTS.md`
-   Show connection/reconnecting state
-   Prevent leaked/duplicate listeners and duplicate event processing
-   Resynchronize canonical state through REST after reconnect
-   Never trust client-supplied room/user IDs as authorization

#### 7. Attachments and files

-   Request upload authorization, upload to the returned URL, confirm
    completion
-   Show progress/errors and cancellation where feasible
-   Download only through authorized backend URLs
-   Handle expired URLs and permission errors
-   Preview only safe, supported file types

#### 8. Search

-   Workspace search over supported result types
-   Loading, empty and error states
-   Navigate results to the correct channel/conversation/message
-   Respect workspace scope and server authorization
-   Add filters/operators only if supported by the API

#### 9. Notifications

-   In-app notification list and unread state
-   Mark one/all read and preferences/quiet hours where supported
-   Browser push only when contracts and configuration support it
-   Do not claim delivery works without real provider/browser testing

#### 10. Profile, privacy and settings

-   Profile editing, avatar, bio and status where supported
-   Privacy settings and account/security settings
-   Correct save/cancel/loading/error states
-   Never rely on client-only checks for privacy enforcement

#### 11. Location sharing

-   Implement point-in-time location sharing and temporary nearby opt-in
    only if required by the existing specification and supported by
    APIs.
-   Ask for browser location permission only after explicit user action.
-   Handle denial and expiry. Do not add continuous tracking unless
    explicitly specified.

#### 12. App shell and UX

-   Responsive workspace layout with sidebar, header, main content and
    thread/detail panel
-   Navigation for workspaces, channels, DMs, search, notifications and
    settings
-   Consistent dialogs, menus, forms, toasts and confirmation flows
-   Loading, empty, error, retry and not-found states
-   Useful page titles, deep links and browser history behavior
-   Desktop, tablet and mobile-web layouts
-   Keyboard accessibility, focus handling, labels and semantic controls
-   No dead buttons, fake production data or placeholder pages in
    claimed-complete features

### Slack-like enhancements

Check the written SLAC specification before treating these as required:
mentions (`@user`, `@here`, `@channel`), rich-text formatting, link
previews, custom emoji, pins, saved items, bookmarks, scheduled
messages, drafts, forwarding, per-channel mute, advanced search
operators, audio/video calls, screen sharing, bots, slash commands,
webhooks, integrations, workflows, collaborative documents, lists,
calendar integrations, enterprise SSO/SCIM, compliance exports and
retention policies.

Implement these only if they are in the actual product scope and
supported by backend contracts. Otherwise, report them as future scope
or a specific backend dependency; do not simulate them in the UI.
Prioritize core collaboration flows.

### Security and correctness

-   Verify every route/action against the documented authorization
    model.
-   Prevent XSS when rendering message content, links and file metadata;
    never render unsanitized HTML.
-   Validate redirect destinations to prevent open redirects.
-   Never log passwords, tokens, signed URLs or private message
    contents.
-   Handle rate limits, network failures, expired sessions and server
    errors.
-   Clear/invalidate cached private data on logout, account switch,
    workspace switch or access revocation.
-   Keep dependencies within compatible, maintained versions.

### Execution order

1.  Inspect repository and `git status`; preserve current work.
2.  Map requirements to actual API endpoints and socket events.
3.  Briefly identify existing, partial and missing features.
4.  Implement in this order:
    1.  App foundation, auth/session and API client
    2.  Workspace shell and navigation
    3.  Channels and membership
    4.  Channel messaging and Socket.IO
    5.  Direct/group conversations
    6.  Threads, reactions, read state and unread UX
    7.  Attachments
    8.  Search
    9.  Notifications
    10. Profile/privacy/settings and required location features
    11. Responsive/accessibility polish and production hardening
5.  For each feature, complete UI + real API integration +
    loading/error/empty states + relevant tests before moving on.
6.  Use the actual scripts in `package.json` for typecheck, lint,
    unit/component tests, E2E and production build.
7.  Fix regressions caused by your changes. Report unrelated
    pre-existing failures separately with evidence.
8.  Run the app and verify key flows against the real backend wherever
    the environment allows. Mocks alone do not prove integration.
9.  Review the diff for dead controls, placeholder data, debug logs,
    duplicate socket listeners, secrets and accidental contract changes.
10. Update README and `.env.example` with accurate setup instructions.

### Acceptance criteria

-   [ ] App starts with documented commands and production build
    succeeds.
-   [ ] No new TypeScript/lint errors.
-   [ ] Login/logout/session restoration work with the actual backend.
-   [ ] Protected routes and permission failures work correctly.
-   [ ] Workspace/channel navigation and supported admin flows work.
-   [ ] Channel and direct messages work in real time.
-   [ ] Typing, presence and supported socket events work without
    duplicate events/listeners.
-   [ ] History, pagination, threads, reactions and read state work
    where supported.
-   [ ] Attachment upload/confirmation/download flow works.
-   [ ] Search and notifications work against actual contracts.
-   [ ] Loading, empty, offline, error, retry and denied states exist
    where relevant.
-   [ ] Responsive layout and keyboard accessibility are checked.
-   [ ] Critical user journeys have automated tests.
-   [ ] No fake implementations or dead controls remain in modules
    marked complete.
-   [ ] External blockers and unimplemented out-of-scope features are
    explicit.
-   [ ] README and `.env.example` are accurate.

### Mandatory final verification --- do not skip

After implementation is complete, **test the application properly before
reporting completion**:

1.  Run the actual project scripts for type-checking, linting,
    unit/component tests, E2E tests and production build where
    available. Do not invent script names; inspect `package.json`.
2.  Start the web app and verify the main workflows against the real
    backend wherever the environment allows. At minimum test
    login/logout/session restore, workspace/channel navigation, channel
    and direct messaging, socket reconnect/event handling,
    threads/reactions, attachment upload/download, search and
    notifications where configured.
3.  Test important negative cases: invalid/expired session, unauthorized
    access, API/network failure, empty results, duplicate socket events,
    revoked access and expired upload/download URLs where applicable.
4.  Fix failures caused by your changes, rerun affected tests, then
    rerun relevant full checks. Do not mark a test passed unless it
    actually ran and passed.
5.  Review the final diff for unused code, dead buttons, placeholders,
    debug logs, secrets, duplicate listeners, unnecessary
    files/dependencies and accidental backend contract changes.
6.  Clearly distinguish automated tests, manual checks, mocked tests and
    real-provider checks. If external credentials, services or devices
    are unavailable, state exactly what could not be verified.
7.  Never claim "no issues" or "production-ready" if a required check
    failed or could not be performed.

### Final report

Return only: 1. Completed features that were implemented and tested 2.
Exact test/build commands and results 3. Remaining real blockers,
including credentials or missing backend contracts 4. Files/modules
changed 5. Exact run instructions

Do not call the application production-ready just because it builds.
Distinguish local success, staging verification and public-production
readiness.

**Start by inspecting the repository, then implement the web application
end to end. Do not stop after writing another plan. Analyze existing
code carefully, reuse what works, and add only code required by verified
requirements. Optimize for minimal boilerplate, minimal duplication,
minimal dependency overhead and fast reliable delivery---not the largest
architecture or the most files.**

------------------------------------------------------------------------

## Scope checklist from the current SLAC backend specification

Verify actual code/contracts for: - Authentication, sessions, password
reset/change, profile and privacy - Workspaces, roles, members,
invitations and ownership transfer - Public/private channels,
membership, roles, lock/archive/delete - Channel messages, DMs, group
conversations and participants - Threads, edits, deletion, reactions,
pagination, deduplication and read state - Socket authentication, rooms,
messages, typing, presence, reconnect and Redis adapter - Attachment
authorization, upload completion and download - Workspace search -
In-app notifications, preferences, device/browser push integration -
Point-in-time location sharing and temporary opt-in if required -
Responsive/accessibility UX, security, tests, environment configuration
and deployment

**No prompt can guarantee zero issues.** The required behavior is to
test honestly, fix reproducible defects and disclose anything that
remains blocked rather than hide it.
