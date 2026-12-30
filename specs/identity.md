# Identity and Account Access

Status: member account direction confirmed; first-slice defaults approved in [onboarding](onboarding.md). See the [index](README.md), [membership](membership.md), and [architecture](../architecture.md).

## Confirmed requirements

- **IDN-01:** Members use private accounts with username/password login. Public biographies, portfolios, and member profile pages are deferred. Public winner credits and names in standings remain separate publication capabilities.
- **IDN-02:** Administrators register approved club members and issue one-time activation invitations, shared privately and manually through WhatsApp. A roster member may exist before activating an account. Activation links are temporary credentials, not reusable monthly upload links.
- **IDN-03:** During activation, the member chooses a username and password. Email is not mandatory. Administrators assist with account recovery after confirmation through an established WhatsApp conversation or in person. ONB defines credential rules, invitation expiry, and session lifetime.
- **IDN-04:** A shared monthly competition link identifies the event. A signed-in member reaches their own submission flow; an unauthenticated visitor must sign in. The link and a selected member name alone do not authorize uploads. Do not implement permanent member access codes alongside account passwords.
- **IDN-05:** Authentication owns credentials, activation, recovery, and sessions. Membership owns club eligibility and division assignments. Competition entries belong to a stable member record, independently of login credentials or future public profiles. Changing credentials must not change entry ownership or historical results.
- **IDN-06:** Administrators may upload on a member's behalf. Record the acting administrator and the submitting member; apply the same entry limit and event cutoff as member uploads. Deactivating membership blocks new member submissions while preserving history.
- **IDN-07:** Use a maintained authentication library and established password hashing and session practices. Enforce permissions on the server for each protected operation. Roster membership, event eligibility, and entry ownership must be checked independently of successful login. Invitation and recovery actions must be auditable.

- **IDN-08:** Each administrator has an individual, named account that never competes; a person who also competes uses a separate member account. There is no superuser: any administrator may invite another by a private seven-day link, renew or cancel pending invitations, issue one-hour recovery after confirming identity, and disable or restore others. Any administrator may correct a visible name or username, including their own, without affecting the password, access or sessions. Nobody disables or recovers their own access here, so one enabled administrator always remains. Disabling ends sessions immediately and revokes unused recovery links and the administrator invitations that account issued. Every action is audited; accounts are never deleted.

## Acceptance scenarios

- Opening Mi cuenta, Eventos or Liga without a session shows the login with a notice naming that destination, and signing in continues there.
- The login password stays hidden until the person shows it with the eye control, and hides again on submit.
- A member invitation can never create an administrator, and a replaced, cancelled or expired administrator link fails.
- Two administrators disabling each other at once leave exactly one enabled.
- Importing an approved member creates a roster identity without requiring an activated account or an email address.
- A valid invitation activates only its intended account; reusing or presenting an expired invitation fails.
- Two signed-in members opening the same event link see their own submission controls and cannot modify each other's entries.
- Knowing another member's name or ID does not authorize submitting as them.
- Password changes and recovery preserve existing photos, points, and historical division assignments.
- A member with deactivated membership cannot submit through an existing session; an administrator's on-behalf upload remains attributed and subject to competition rules.

## Open decisions

- Future self-service identity changes and additional administrative role granularity; the first milestone uses member/admin roles and password-only administrator login.
- Whether an administrator who also competes in an event may operate its judging, since administration reveals authors and totals.
- Production operator custody and recovery procedures; the first administrator is provisioned interactively under ONB, not seeded with default credentials.
- Member account closure, session revocation details, and any future self-service recovery method.
- Invited judges retain their separately scoped event access described in [judging](judging.md); event-scoped individual code binding and lifecycle follow JDG-16.
