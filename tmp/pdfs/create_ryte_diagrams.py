from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib import colors
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.lib.colors import HexColor
from pathlib import Path
import textwrap

OUT = Path('output/pdf/ryte-people-aws-architecture-and-workflows.pdf')
OUT.parent.mkdir(parents=True, exist_ok=True)
W, H = (1320, landscape(A3)[1])
c = canvas.Canvas(str(OUT), pagesize=(W, H), pageCompression=1)
c.setTitle('Ryte People - AWS Architecture and Workflows')
c.setAuthor('Ryte People implementation plan')

INK = HexColor('#172B4D'); MUTED = HexColor('#52627A'); LINE = HexColor('#9AA8B8')
BLUE = HexColor('#EAF2FF'); BLUE_D = HexColor('#2457A7'); PURPLE = HexColor('#F2EDFF')
PURPLE_D = HexColor('#6840A5'); GREEN = HexColor('#EAF7EF'); GREEN_D = HexColor('#26734D')
AMBER = HexColor('#FFF5DF'); AMBER_D = HexColor('#946200'); GRAY = HexColor('#F3F5F7')
RED = HexColor('#FCEDEC'); RED_D = HexColor('#A23A35'); WHITE = colors.white

def txt(x,y,s,size=9,color=INK,font='Helvetica'):
    c.setFillColor(color); c.setFont(font,size); c.drawString(x,y,str(s))

def wrap(s, width, font='Helvetica', size=8):
    words = str(s).split(); lines=[]; line=''
    for word in words:
        test=(line+' '+word).strip()
        if stringWidth(test,font,size) <= width: line=test
        else:
            if line: lines.append(line)
            line=word
    if line: lines.append(line)
    return lines

def box(x,y,w,h,title,lines=(),fill=WHITE,stroke=LINE,accent=None,title_size=10,body_size=8.2,r=8):
    c.setLineWidth(0.9); c.setFillColor(fill); c.setStrokeColor(stroke)
    c.roundRect(x,y,w,h,r,fill=1,stroke=1)
    if accent:
        c.setFillColor(accent); c.roundRect(x,y+h-5,w,5,2,fill=1,stroke=0)
    txt(x+10,y+h-20,title,title_size,INK,'Helvetica-Bold')
    yy=y+h-35
    for item in lines:
        for ln in wrap(item,w-20,size=body_size):
            txt(x+10,yy,ln,body_size,MUTED); yy-=11
        yy-=2

def group(x,y,w,h,label,fill=GRAY,stroke=LINE,dashed=False):
    c.setFillColor(fill); c.setStrokeColor(stroke); c.setLineWidth(.8)
    if dashed: c.setDash(4,3)
    c.roundRect(x,y,w,h,12,fill=1,stroke=1)
    c.setDash()
    txt(x+10,y+h-17,label,8,stroke,'Helvetica-Bold')

def arrow(x1,y1,x2,y2,label=None,color=LINE,dashed=False,offset=6):
    c.saveState(); c.setStrokeColor(color); c.setFillColor(color); c.setLineWidth(1.15)
    if dashed: c.setDash(4,3)
    c.line(x1,y1,x2,y2)
    import math
    a=math.atan2(y2-y1,x2-x1); L=6
    p1=(x2-L*math.cos(a-.48),y2-L*math.sin(a-.48)); p2=(x2-L*math.cos(a+.48),y2-L*math.sin(a+.48))
    q=c.beginPath(); q.moveTo(x2,y2); q.lineTo(*p1); q.lineTo(*p2); q.close()
    c.drawPath(q,fill=1,stroke=0)
    c.restoreState()
    if label:
        txt((x1+x2)/2+2,(y1+y2)/2+offset,label,7,color,'Helvetica')

def header(title, sub, n):
    txt(34,H-37,'RYTE PEOPLE  /  IMPLEMENTATION ARCHITECTURE',8,MUTED,'Helvetica-Bold')
    txt(34,H-69,title,23,INK,'Helvetica-Bold')
    txt(34,H-88,sub,9,MUTED)
    c.setStrokeColor(HexColor('#D9E0E8')); c.line(34,H-101,W-34,H-101)
    txt(W-53,H-38,f'{n} / 4',8,MUTED,'Helvetica-Bold')

def footer(note='Phase 1 only. Notifications and announcements are Phase 2.'):
    c.setStrokeColor(HexColor('#D9E0E8')); c.line(34,27,W-34,27)
    txt(34,14,note,7,MUTED)
    txt(W-210,14,'Ryte People  |  Architecture proposal',7,MUTED)

# PAGE 1 — target AWS architecture
header('AWS solution architecture', 'Phase 1 | modular serverless monolith: one FastAPI codebase, seven API Lambda functions, DynamoDB single-region data model.',1)

# Main flow swimlanes
group(30,455,150,225,'USERS',GREEN,GREEN_D)
box(45,574,120,74,'Workforce users',['employees, consultants, interns','profile, leave, attendance, documents'],GREEN,GREEN_D,GREEN_D)
box(45,488,120,56,'HR / Admin / Manager',['Leadership + Compliance','scoped access'],GREEN,GREEN_D,GREEN_D)

group(195,455,180,225,'WEB + IDENTITY',BLUE,BLUE_D)
box(210,570,150,78,'React.js web app',['existing hosting; HTTPS','desktop + mobile browser'],BLUE,BLUE_D,BLUE_D)
box(210,475,150,65,'Amazon Cognito User Pool',['Google federation','JWT access token'],BLUE,BLUE_D,BLUE_D)

group(390,455,165,225,'API ENTRY',AMBER,AMBER_D)
box(405,558,135,90,'API Gateway REST API',['Cognito authorizer','OpenAPI routes','request validation / throttles'],AMBER,AMBER_D,AMBER_D)
box(405,475,135,54,'Authentication context',['JWT subject → employee','status + role + scope'],AMBER,AMBER_D,AMBER_D)

group(570,455,275,225,'APPLICATION  |  7 API LAMBDAS',PURPLE,PURPLE_D)
box(585,565,245,90,'Shared FastAPI / Mangum runtime',['Python layer: auth context, validation, errors, logging','per-function IAM; domain handlers share one release'],PURPLE,PURPLE_D,PURPLE_D)
box(585,482,112,62,'People · Settings',['directory, profiles','holidays, policy'],WHITE,PURPLE_D,PURPLE_D,9)
box(710,482,120,62,'Attendance · Reports',['punches, corrections','summaries / exports'],WHITE,PURPLE_D,PURPLE_D,9)
box(585,395,112,48,'Leave · Approvals',['leave + comp-off'],WHITE,PURPLE_D,PURPLE_D,9)
box(710,395,120,48,'Documents',['metadata + RTW','signed upload URL'],WHITE,PURPLE_D,PURPLE_D,9)

group(860,455,215,225,'DATA  |  DYNAMODB + S3',GREEN,GREEN_D)
box(875,570,185,78,'DynamoDB · 6 tables / 7 GSIs',['PeopleCore · Attendance','LeaveWorkflow · DocumentRecords','Audit · OperationalState'],GREEN,GREEN_D,GREEN_D)
box(875,475,185,62,'Private S3 documents bucket',['short-lived presigned upload/download','SSE-KMS · versioning · block public access'],GREEN,GREEN_D,GREEN_D)

group(1090,455,200,225,'OPERATIONS + SECURITY',GRAY,LINE)
box(1105,570,170,78,'Observability',['CloudWatch Logs, metrics, alarms','X-Ray tracing (optional)'],WHITE,LINE)
box(1105,475,170,62,'Security controls',['IAM least privilege · KMS','CloudTrail · Secrets Manager*'],WHITE,LINE)

arrow(165,610,210,610,'HTTPS')
arrow(285,570,285,540,'Google SSO')
arrow(360,610,405,610,'Bearer JWT')
arrow(540,603,585,603,'authorized route')
arrow(830,600,875,600,'read / write')
arrow(830,414,875,505,'file metadata / URL',color=PURPLE_D)
arrow(697,505,875,605,'domain data',color=PURPLE_D)
arrow(830,505,875,600,color=PURPLE_D)
arrow(830,426,875,600,color=PURPLE_D)
arrow(540,498,585,513,'claims',color=AMBER_D)
arrow(1075,610,1105,610,'logs / metrics')

# Deferred scheduled attendance flow
group(30,250,1045,134,'PHASE 2 ONLY · FEATURES / ROUTES / AWS RESOURCES OFF IN MVP · DETAILS ON PAGE 4',GRAY,LINE,True)
box(50,272,180,78,'EventBridge Scheduler',['timezone-aware schedule','invokes scheduled job'],WHITE,LINE)
box(275,272,205,78,'AttendanceJob Lambda',['automatic daily records','idempotent writes'],WHITE,LINE)
box(530,272,215,78,'DynamoDB',['Attendance + OperationalState','Audit'],WHITE,LINE)
box(795,272,210,78,'SQS DLQ',['schedule delivery failures','retry exhaustion'],WHITE,LINE)
arrow(230,311,275,311,'scheduled invoke',color=LINE,dashed=True)
arrow(480,311,530,311,'read / write',color=LINE,dashed=True)
arrow(230,287,795,287,'delivery failure after retries',color=LINE,dashed=True,offset=-12)

footer('Phase 1 deployment excludes all Phase 2 UI, routes, schedules, and AWS resources.'); c.showPage()

# PAGE 2 — user workflows
header('Phase 1 workflows', 'Every request is authenticated, then authorized by live employee status, role, and resource scope in the backend.',2)

def flow_card(x,y,w,h,title,steps,accent=BLUE_D):
    c.setFillColor(WHITE); c.setStrokeColor(HexColor('#CCD5DF')); c.roundRect(x,y,w,h,10,fill=1,stroke=1)
    c.setFillColor(accent); c.roundRect(x,y+h-6,w,6,2,fill=1,stroke=0)
    txt(x+14,y+h-27,title,12,INK,'Helvetica-Bold')
    yy=y+h-53
    for i,s in enumerate(steps,1):
        c.setFillColor(accent); c.circle(x+20,yy+2,8,fill=1,stroke=0)
        c.setFillColor(WHITE); c.setFont('Helvetica-Bold',7); c.drawCentredString(x+20,yy-1,str(i))
        lines=wrap(s,w-53,size=8.3)
        for j,line in enumerate(lines): txt(x+36,yy-1-j*11,line,8.3,MUTED)
        yy-=max(31,11*len(lines)+14)
        if i < len(steps):
            c.setStrokeColor(HexColor('#CBD4DE')); c.line(x+20,yy+9,x+20,yy-2)

flow_card(35,440,395,310,'1 · Sign-in and access',['User chooses “Continue with Google” in React.js.','Cognito federates to Google and returns signed JWT.','Browser calls API Gateway with the token.','Cognito authorizer validates token; API Lambda resolves `sub` to the pre-provisioned PeopleCore employee.','Lambda checks active status, role, and data scope on every request; denies by default.'],BLUE_D)
flow_card(445,440,395,310,'2 · People administration / onboarding',['Admin creates or imports a person and assigns worker type, manager, country, role, and start date.','People Lambda validates required fields and unique identity; writes PeopleCore + Audit.','Employee signs in with matching Google account; no self-registration.','Role-appropriate pages become available. HR can review required documents and RTW evidence.'],GREEN_D)
flow_card(855,440,395,310,'3 · Attendance and correction',['Employee or authorized admin records the attendance action; the API stores the timestamped record in Attendance.','Employee views history and submits a correction with reason/evidence.','Admin/manager reviews; the decision updates Attendance and appends Audit.','No scheduled attendance generator runs in Phase 1.'],AMBER_D)

flow_card(35,105,595,300,'4 · Leave / comp-off request and approval',['Employee checks policy, holiday calendar, and available balance.','Leave Lambda validates dates, overlap, eligibility, and balance; a DynamoDB transaction creates request, reserves balance, records approval stage, and writes Audit.','Approver 1 reviews (manager / configured approver); if required, approver 2 reviews. Each action is checked against assigned scope.','Approval finalizes leave; rejection requires a reason and releases reserved balance. Cancellation follows configured policy and approval.','Phase 1 status is visible in the app; notifications are Phase 2.'],PURPLE_D)
flow_card(650,105,600,300,'5 · Documents, reports, and audit',['Documents Lambda checks authorization and returns a short-lived, object-scoped presigned S3 URL.','Browser uploads directly to private S3; completion call records metadata/status in DocumentRecords.','HR / Compliance reviews the document and records outcome; protected downloads use a fresh signed URL.','Reports Lambda queries approved DynamoDB access patterns and returns summaries/exports.','Sensitive writes and approval decisions append actor, action, target, time, and request ID to Audit.'],BLUE_D)
footer('Role examples: employee self-scope; manager team-scope; HR/admin people scope; Leadership authorized reports; Compliance restricted document/RTW scope. Final permission matrix is a product sign-off item.')
c.showPage()

# PAGE 3 — inventory, data/API mapping, pipeline detail
header('Build map and operational flow', 'Minimum Phase 1 AWS footprint. Counts are planning estimates; final API contract and permission matrix are confirmed before implementation.',3)

# left: Lambda/API map
group(30,385,600,350,'LAMBDA + API DOMAIN MAP  |  7 PHASE 1 FUNCTIONS',PURPLE,PURPLE_D)
rows=[
('1 People','directory, profile, employee lifecycle, manager/team scope'),
('2 Attendance','daily records, self-service history, correction requests'),
('3 Leave','balances, leave / cancellation / comp-off requests'),
('4 Approvals','assigned queue, approve / reject, reason, stage transition'),
('5 Documents','requests, metadata, presigned URL, HR / RTW review'),
('6 Settings','holidays, schedules, policy/configuration'),
('7 Reports','authorized summaries, exports, audit lookup')]
for i,(a,b) in enumerate(rows):
    yy=697-i*36
    if i%2==0:
        c.setFillColor(HexColor('#FAFBFC')); c.rect(45,yy-8,570,31,fill=1,stroke=0)
    txt(55,yy+7,a,8.5,INK,'Helvetica-Bold'); txt(167,yy+7,b,8,MUTED)
txt(48,405,'One REST API; seven domain handlers share auth, validation, errors, and logging. Scheduled attendance generator is deferred to Phase 2.',7.6,MUTED)

# middle: tables
group(650,385,610,350,'DYNAMODB MODEL  |  6 TABLES, 7 GSIs',GREEN,GREEN_D)
tables=[
('PeopleCore · 2 GSI','employee profile, role/scope, org, worker type, schedule, policy refs'),
('Attendance · 2 GSI','employee-day records, punches, correction status; org/month and exception queues'),
('LeaveWorkflow · 2 GSI','balances, requests, staged approvals, comp-off; pending approvals + org/month'),
('DocumentRecords · 1 GSI','document metadata, request/review/expiry status; review and expiry queue'),
('Audit · 0 GSI','append-only actor/action/target/time/request-ID records'),
('OperationalState · 0 GSI','idempotency keys for safe retries; TTL for safe expiry')]
for i,(a,b) in enumerate(tables):
    yy=690-i*42
    txt(670,yy,a,8.5,INK,'Helvetica-Bold')
    for j,line in enumerate(wrap(b,550,size=7.6)): txt(670,yy-12-j*10,line,7.6,MUTED)
    if i<5: c.setStrokeColor(HexColor('#E1E7ED')); c.line(670,yy-25,1238,yy-25)
txt(670,405,'S3 holds file bytes; DynamoDB holds searchable metadata. No PII or document bytes in logs.',7.6,MUTED)

# API and service footprint band
group(30,260,1230,98,'API + AWS SERVICE FOOTPRINT',BLUE,BLUE_D)
box(48,280,275,57,'~40 REST operations (estimate)',['Health/session & dashboard; People; Documents; Attendance; Leave/approvals; comp-off; settings/holidays; reports/audit'],WHITE,BLUE_D,BLUE_D,9,7.5)
box(340,280,275,57,'Core AWS services',['API Gateway REST · Cognito · Lambda · DynamoDB · private S3'],WHITE,BLUE_D,BLUE_D,9,7.5)
box(632,280,275,57,'Security + operations',['IAM · KMS · CloudWatch · CloudTrail; alarms for errors, throttles, and latency'],WHITE,BLUE_D,BLUE_D,9,7.5)
box(924,280,315,57,'Phase 2 (not in MVP)',['+3 Lambdas; Engagement table + 1 GSI; Scheduler; delivery queue + DLQ; Scheduler DLQ. SES optional.'],WHITE,BLUE_D,BLUE_D,9,7.5)

# pipeline sequence
group(30,90,1230,145,'CI/CD PIPELINE  |  AZURE DEVOPS + EXISTING AWS CONNECTION',AMBER,AMBER_D)
pipeline=[('1','Pull request','lint + unit tests + dependency / SAM template checks'),('2','Build / package','SAM build; publish the versioned deployment artifact'),('3','Existing AWS service connection','Pipeline selects the AWS connection already configured for this repo'),('4','AWSShellScript@1','Task supplies connection credentials to the deployment script'),('5','Deploy / promote','Script deploys with SAM / CloudFormation; gated dev → staging → prod')]
xs=[48,292,536,780,1024]
for i,(n,title,desc) in enumerate(pipeline):
    box(xs[i],123,208,72,title,[desc],WHITE,AMBER_D,AMBER_D,9,7.3)
    c.setFillColor(AMBER_D); c.circle(xs[i]+12,206,8,fill=1,stroke=0); c.setFillColor(WHITE); c.setFont('Helvetica-Bold',7); c.drawCentredString(xs[i]+12,203,n)
    if i<4: arrow(xs[i]+208,158,xs[i+1]-8,158,color=AMBER_D)
footer('Phase 1: 7 API Lambdas, 6 tables, 7 GSIs. Phase 2 adds attendance automation, notifications, reminders and announcements.')
c.showPage()

# PAGE 4 — Phase 2 architecture and workflows (not enabled in MVP)
header('Phase 2 architecture: engagement + automation', 'Deferred scope only | no Phase 2 UI routes, schedules, Lambda functions, queues or tables are deployed in the MVP.',4)
group(30,385,1260,335,'PHASE 2 BOUNDARY  |  ENABLE ONLY IN A LATER RELEASE',GRAY,LINE,True)

# Notification / announcement architecture
group(45,505,1230,195,'ANNOUNCEMENTS, NOTIFICATIONS + REMINDERS',BLUE,BLUE_D)
box(60,605,130,68,'React.js app',['admin publish','employee inbox / ack'],WHITE,BLUE_D,BLUE_D,9,7.5)
box(215,605,145,68,'Existing API Gateway',['Phase 2 routes added','when released'],WHITE,BLUE_D,BLUE_D,9,7.5)
box(385,605,175,68,'Engagement API Lambda',['announcement CRUD','inbox, read / ack, reminder setup'],PURPLE,PURPLE_D,PURPLE_D,9,7.5)
box(620,605,185,68,'Engagement table · new',['announcements, reminder metadata','inbox items + acknowledgements','1 proposed GSI: user inbox/date'],GREEN,GREEN_D,GREEN_D,9,7.3)
box(1035,605,205,68,'Amazon SES · optional',['email delivery only if approved','in-app inbox remains primary'],WHITE,LINE,LINE,9,7.5)

box(60,520,190,65,'EventBridge Scheduler',['due reminders enqueue','at configured time'],WHITE,AMBER_D,AMBER_D,9,7.5)
box(385,520,175,65,'SQS queue + DLQ',['notification fanout','redrive failed delivery'],WHITE,AMBER_D,AMBER_D,9,7.5)
box(620,520,185,65,'NotificationWorker Lambda',['audience-scoped fanout','idempotent inbox delivery'],PURPLE,PURPLE_D,PURPLE_D,9,7.5)
arrow(190,639,215,639)
arrow(360,639,385,639)
arrow(560,639,620,639,'store / read',color=PURPLE_D)
arrow(472,605,472,585,'enqueue campaign')
arrow(250,552,385,552,'scheduled reminder',color=AMBER_D)
arrow(560,552,620,552,'SQS trigger',color=AMBER_D)
arrow(712,585,712,605,'write inbox',color=PURPLE_D)
arrow(805,552,1035,620,'optional email',color=LINE,dashed=True,offset=3)

# Automated attendance architecture
group(45,405,1230,82,'AUTOMATED ATTENDANCE  |  PHASE 2 ONLY',AMBER,AMBER_D)
box(60,420,240,48,'EventBridge Scheduler',['employee / schedule time zone'],WHITE,AMBER_D,AMBER_D,9,7.4)
box(375,420,235,48,'AttendanceJob Lambda',['daily generation; idempotent'],PURPLE,PURPLE_D,PURPLE_D,9,7.4)
box(685,420,300,48,'Phase 1 DynamoDB tables',['PeopleCore read → Attendance, OperationalState, Audit'],GREEN,GREEN_D,GREEN_D,9,7.4)
box(1050,420,190,48,'CloudWatch alarms',['job errors / missed runs'],WHITE,LINE,LINE,9,7.4)
arrow(300,444,375,444,'scheduled invoke',color=AMBER_D)
arrow(610,444,685,444,'read / write',color=PURPLE_D)

# User-visible workflows
flow_card(35,88,395,275,'Announcement publish + acknowledgement',['HR/Admin drafts and publishes an announcement to an authorized audience.','Engagement API stores the post and queues delivery work.','NotificationWorker creates in-app inbox items; employee reads and acknowledges in React.js.','The acknowledgement is stored in the Engagement table for the authorized HR/Admin view.'],BLUE_D)
flow_card(445,88,395,275,'Reminder creation + delivery',['Authorized user or workflow creates a reminder with audience and due time.','EventBridge Scheduler sends the due reminder to SQS; the worker creates inbox entries.','Email can be delivered through SES if that channel is approved and configured.','Retries and DLQs capture failures; CloudWatch alarms surface delivery issues.'],AMBER_D)
flow_card(855,88,395,275,'Automated attendance',['A configured schedule invokes AttendanceJob for eligible employees.','The job reads PeopleCore schedules and writes daily entries using idempotent keys.','Attendance changes and job markers are audited; CloudWatch reports errors.','This scheduled flow remains disabled and undeployed throughout Phase 1.'],PURPLE_D)
footer('Phase 2 estimate: +3 Lambdas, +1 Engagement table / 1 GSI, EventBridge schedules, SQS delivery queue + DLQ, separate Scheduler DLQ; SES optional.')
c.save()
print(OUT.resolve())
