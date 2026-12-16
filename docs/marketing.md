# Marketing operations

Open **Marketing → Campaigns**. The dashboard, reports and campaign tabs use the same PostgreSQL data. Previous Sales campaign links redirect to Marketing.

## Review and execution

1. An admin creates a draft, selects products and contacts, sets targets and dates, and prepares content. Selecting an account adds context only. Recipients come from selected contacts. Technical files remain internal.
2. Under **Audience Management**, record the source and date of permission for each address and channel. Unknown and suppressed addresses cannot receive campaign messages. Existing lead email opt-outs also block campaign email.
3. Submit for review. An admin can approve or return the plan to draft. Admin is the existing review role. A separate approver is not enforced. Editing an approved plan requires returning it to draft.
4. Schedule the approved campaign. Dates are entered in local time and stored in UTC. Past starts become eligible on the next scan. Email and WhatsApp require a configured provider. Exhibitions, launches, sample and retention campaigns activate internal work and notifications without sending messages.
5. Under **Content**, check individual delivery attempts and failures. SMTP acceptance confirms submission to the server. An unknown result requires checking the provider before resending.
6. Use **Leads**, **Samples** and **Deals** to link existing records. Open a sample to approve it, record dispatch and complete feedback. On the campaign's Samples tab, convert a completed trial with feedback into a qualified deal. Create quotations and sales orders through their existing modules, then link them in Deals.
7. Record whole-rupee expenses under **Budget**. **Activity** records changes. Archiving cancels queued work and hides the campaign from default reports. It cannot recall messages already submitted to providers.

## Attribution

Each lead, sample, quotation, deal or order can belong to one campaign. Unlink it before correcting its attribution. There is no automatic matching by company name. Revenue is finalized sales invoices less credits, with a fallback to paid orders without invoices. Cancelled orders do not count. Customer acquisition cost uses distinct customers on linked non-cancelled orders, including existing customers. Monthly reports group by campaign start. Monetary totals for historical campaigns without a plan are excluded from spend.

## Runtime

Deploy Prisma migrations and generate the client before starting the API. The API hosts the BullMQ marketing worker. Keep Redis available. The worker checks due campaigns every 15 seconds, limits the queue to eight jobs per second and tries explicitly retryable failures up to four times. Campaign status changes use version checks and deliveries are unique per campaign, channel and address. Socket.IO uses the /marketing-live path with a short-lived ticket. Route that path to the API or configure NEXT_PUBLIC_MARKETING_SOCKET_URL in the web app.

Customer delivery defaults to disabled. Configure the values in apps/api/.env.example through deployment secrets. MARKETING_PUBLIC_URL is the web application's HTTPS origin. The unsubscribe page uses a confirmation POST. Email uses CRM_SMTP_URL and CRM_SMTP_FROM. WhatsApp uses Twilio with an authorized sender in E.164 format and an approved content template. Template variable 1 holds campaign text and variable 2 holds the unsubscribe URL. Include explicit unsubscribe wording in the template. Set MARKETING_SEND_ENABLED=true only after checking the provider, template, consent and public URL in an authorized test environment.

## Verification

Run `npm run test:marketing` from the repository root. The suite requires local PostgreSQL with permission to create an isolated schema and Redis on IPv6 loopback port 6379. It creates and removes a random test schema and a separate marketing queue. Provider calls are simulated.

For browser coverage, run the web development server at localhost:3000 and run `npm run test:marketing:browser` with Chrome installed. The test routes browser API calls to the disposable Nest instance. It does not test the production identity provider, public proxy or real outbound delivery.
