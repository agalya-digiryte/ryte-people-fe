
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import type { LeaveRequest } from "@/features/leave/leave-page";

type NotificationCategory = "Leave" | "Attendance" | "Profile" | "Policy" | "Documents" | "Right to Work";
type InboxFilter = "all" | "unread" | "action";
type NotificationItem = {
  id: string;
  title: string;
  detail: string;
  time: string;
  category: NotificationCategory;
  unread: boolean;
  needsAction: boolean;
  actionLabel?: string;
  destination?: string;
  acknowledgement?: boolean;
};
type AnnouncementReply = { author: string; text: string; time: string };
type Announcement = {
  id: string;
  title: string;
  body: string;
  author: string;
  time: string;
  requiresAcknowledgement: boolean;
  acknowledged: boolean;
  read: boolean;
  reacted: boolean;
  replies: AnnouncementReply[];
};

const currentUser = "Alex Lee";
const adminNotifications: NotificationItem[] = [
  { id: "admin-leave", title: "Leave requests need your review", detail: "Four leave and comp-off requests are assigned to you.", time: "12 minutes ago", category: "Leave", unread: true, needsAction: true, actionLabel: "Review requests", destination: "Leave & holidays" },
  { id: "admin-attendance", title: "Attendance corrections are waiting", detail: "Two requests need an Admin decision before employees can check in.", time: "Today · 9:18 am", category: "Attendance", unread: true, needsAction: true, actionLabel: "Review attendance", destination: "Attendance" },
  { id: "admin-profile", title: "An employee profile is incomplete", detail: "Maya Patel has two permitted profile details to complete. Her reminder will continue until then.", time: "Today · 8:40 am", category: "Profile", unread: false, needsAction: true, actionLabel: "Review employee", destination: "People" },
  { id: "admin-profile-change", title: "An employee profile change needs review", detail: "A non-sensitive self-service profile change is waiting for HR review.", time: "Yesterday · 4:12 pm", category: "Profile", unread: false, needsAction: true, actionLabel: "Review change", destination: "People" },
  { id: "admin-rtw", title: "A Right to Work renewal is approaching", detail: "Eligible UK employees renew their Right to Work document every three months. Review the employee profiles due for renewal.", time: "Yesterday", category: "Right to Work", unread: false, needsAction: true, actionLabel: "Open People", destination: "People" },
  { id: "admin-document", title: "A document expiry follow-up is due", detail: "A permitted employee record needs an expiry review.", time: "18 Nov 2026", category: "Documents", unread: false, needsAction: false, actionLabel: "Review People", destination: "People" },
];

const employeeNotifications: NotificationItem[] = [
  { id: "employee-leave", title: "Your leave request was approved", detail: "Paid leave for 16 December has been approved.", time: "Yesterday · 3:24 pm", category: "Leave", unread: true, needsAction: false, actionLabel: "View leave", destination: "Leave & holidays" },
  { id: "employee-profile", title: "Complete your profile details", detail: "Add your emergency contact to finish the permitted profile fields. A daily reminder will continue until complete.", time: "Today · 8:00 am", category: "Profile", unread: true, needsAction: true, actionLabel: "Complete profile", destination: "My Profile" },
  { id: "employee-policy", title: "Employee handbook acknowledgement due", detail: "Review the updated handbook notice and record your acknowledgement.", time: "Today · 8:00 am", category: "Policy", unread: true, needsAction: true, actionLabel: "Acknowledge", acknowledgement: true },
  { id: "employee-missed-punch", title: "Your check-in is still missing", detail: "Your scheduled check-in has been missing for one hour. Check in or request a correction if something went wrong.", time: "Today · 10:00 am", category: "Attendance", unread: false, needsAction: true, actionLabel: "Open attendance", destination: "Attendance" },
  { id: "employee-attendance", title: "Resolve yesterday’s missed check-in", detail: "Request an attendance correction or apply leave before your next check-in.", time: "Today · 8:00 am", category: "Attendance", unread: false, needsAction: true, actionLabel: "Open attendance", destination: "Attendance" },
  { id: "employee-document", title: "A personal record is approaching expiry", detail: "Review the expiry follow-up assigned to you in your profile.", time: "17 Nov 2026", category: "Documents", unread: false, needsAction: true, actionLabel: "Review profile", destination: "My Profile" },
];

const designatedNotifications: NotificationItem[] = [
  { id: "team-away", title: "Jordan Morgan is away today", detail: "Jordan is outside the Leadership Team. Current-day absence alerts follow your role access.", time: "Today · 8:15 am", category: "Leave", unread: true, needsAction: false, actionLabel: "View team leave", destination: "Leave & holidays" },
  { id: "team-leave-request", title: "A leave update is available", detail: "Maya Patel’s request changed. You can view the update within your team access.", time: "Yesterday · 4:30 pm", category: "Leave", unread: false, needsAction: false, actionLabel: "View team leave", destination: "Leave & holidays" },
  { id: "designated-policy", title: "A policy acknowledgement is due", detail: "Review the assigned employee handbook notice and record your acknowledgement.", time: "Today · 8:00 am", category: "Policy", unread: true, needsAction: true, actionLabel: "Acknowledge", acknowledgement: true },
];

const initialAnnouncements: Announcement[] = [
  {
    id: "announcement-handbook",
    title: "Updated employee handbook",
    body: "The employee handbook now includes updated guidance for attendance corrections and leave requests. Please review this notice and acknowledge that you have read it.",
    author: "People Team",
    time: "Today · 9:00 am",
    requiresAcknowledgement: true,
    acknowledged: false,
    read: false,
    reacted: false,
    replies: [{ author: "Maya Patel", text: "Thanks for sharing the update.", time: "Today · 9:36 am" }],
  },
  {
    id: "announcement-welcome",
    title: "Welcome Kiran to the team",
    body: "Please join us in welcoming Kiran Das, who has joined the Consultants team. We’re glad to have you with us.",
    author: "People Team",
    time: "19 Nov 2026",
    requiresAcknowledgement: false,
    acknowledged: true,
    read: true,
    reacted: false,
    replies: [],
  },
];

const recipientOptions = [
  { name: "Alex Lee", role: "Admin" },
  { name: "Jordan Morgan", role: "Manager role" },
  { name: "Sam Kim", role: "Leadership Team" },
  { name: "Priya Shah", role: "Employee" },
];

function getNotifications(role: PreviewRole): NotificationItem[] {
  if (role === "admin" || role === "super-admin") return adminNotifications;
  if (role === "manager" || role === "leadership") return designatedNotifications;
  return employeeNotifications;
}

function notificationIcon(category: NotificationCategory) {
  if (category === "Attendance") return "clock";
  if (category === "Leave") return "calendar";
  if (category === "Profile") return "people";
  if (category === "Documents" || category === "Policy") return "edit";
  return "bell";
}

export function NotificationsPage({ role, onNavigate, announcementPublishing, leaveRequests }: { role: PreviewRole; onNavigate: (page: string) => void; announcementPublishing: boolean; leaveRequests: LeaveRequest[] }) {
  const baseItems = getNotifications(role);
  const currentReviewer = role === "manager" ? "Jordan Morgan" : role === "leadership" ? "Sam Kim" : "Alex Lee";
  const leaveReviewNotifications: NotificationItem[] = leaveRequests.filter(request => request.kind === "leave" && request.status === "Awaiting approval" && request.approvers.includes(currentReviewer)).map(request => {
    const reviewerIndex = request.approvers.indexOf(currentReviewer);
    const isCurrentApprover = request.stage === reviewerIndex;
    const detail = isCurrentApprover ? `This request is waiting for your Approver ${reviewerIndex + 1} decision.` : reviewerIndex < request.stage ? `Approver ${reviewerIndex + 1} approved. The request is now with Approver ${request.stage + 1}.` : `Both approvers were notified. This request is waiting for Approver 1 before it reaches you.`;
    return { id: `leave-review-${request.id}`, title: `${request.leaveType} request · ${request.employee}`, detail, time: "Just now", category: "Leave", unread: true, needsAction: isCurrentApprover, actionLabel: isCurrentApprover ? "Review request" : "View request", destination: "Approvals" };
  });
  const items = [...leaveReviewNotifications, ...baseItems];
  const [readIds, setReadIds] = useState<string[]>([]);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<"inbox" | "announcements">("inbox");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [announcements, setAnnouncements] = useState(initialAnnouncements);
  const [recipientDraft, setRecipientDraft] = useState(["Alex Lee", "Jordan Morgan", "Sam Kim"]);
  const [savedRecipients, setSavedRecipients] = useState(["Alex Lee", "Jordan Morgan", "Sam Kim"]);
  const [recipientNotice, setRecipientNotice] = useState("");
  const [recipientError, setRecipientError] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [announcementNotice, setAnnouncementNotice] = useState("");
  const [announcementError, setAnnouncementError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [replyOpenId, setReplyOpenId] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const isAdmin = role === "admin" || role === "super-admin";
  const canPublish = announcementPublishing && (isAdmin || role === "leadership");
  const unreadCount = items.filter(item => !readIds.includes(item.id)).length;
  const acknowledgementCount = announcements.filter(item => item.requiresAcknowledgement && !item.acknowledged).length;
  const filteredItems = items.filter(item => {
    if (filter === "unread") return !readIds.includes(item.id);
    if (filter === "action") return item.needsAction && !completedIds.includes(item.id);
    return true;
  });

  function markRead(id: string) {
    setReadIds(current => current.includes(id) ? current : [...current, id]);
  }

  function useNotificationAction(item: NotificationItem) {
    markRead(item.id);
    if (item.acknowledgement) {
      setCompletedIds(current => current.includes(item.id) ? current : [...current, item.id]);
      return;
    }
    if (item.destination) onNavigate(item.destination);
  }

  function toggleRecipient(name: string) {
    setRecipientDraft(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name]);
    setRecipientNotice("");
    setRecipientError("");
  }

  function saveRecipients() {
    if (recipientDraft.length === 0) {
      setRecipientError("Select at least one person to receive leave alerts.");
      setRecipientNotice("");
      return;
    }
    setSavedRecipients([...recipientDraft]);
    setRecipientError("");
    setRecipientNotice("Leave alert recipients saved.");
  }

  function publishAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (!cleanTitle || !cleanBody) {
      setAnnouncementError("Enter an announcement title and message.");
      return;
    }
    setAnnouncements(current => [{
      id: "announcement-" + Date.now(),
      title: cleanTitle,
      body: cleanBody,
      author: currentUser,
      time: "Just now",
      requiresAcknowledgement: false,
      acknowledged: true,
      read: true,
      reacted: false,
      replies: [],
    }, ...current]);
    setTitle("");
    setBody("");
    setAnnouncementError("");
    setAnnouncementNotice("Announcement published.");
    setComposerOpen(false);
  }

  function toggleReaction(id: string) {
    setAnnouncements(current => current.map(item => item.id === id ? { ...item, reacted: !item.reacted, read: true } : item));
  }

  function acknowledgeAnnouncement(id: string) {
    setAnnouncements(current => current.map(item => item.id === id ? { ...item, acknowledged: true, read: true } : item));
  }

  function submitReply(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const reply = (replyDrafts[id] || "").trim();
    if (!reply) return;
    setAnnouncements(current => current.map(item => item.id === id ? {
      ...item,
      read: true,
      replies: [...item.replies, { author: currentUser, text: reply, time: "Just now" }],
    } : item));
    setReplyDrafts(current => ({ ...current, [id]: "" }));
    setReplyOpenId("");
  }

  return <section className="notifications-page" aria-labelledby="notifications-title">
    <div className="page-heading notifications-heading">
      <div>
        <h1 id="notifications-title">Notifications<span className="title-period">.</span></h1>
        <p>Important updates, reminders and announcements for your workspace.</p>
      </div>
      {activeTab === "inbox" && unreadCount > 0 && <button className="notification-mark-all" onClick={() => setReadIds(items.map(item => item.id))}>Mark all as read</button>}
    </div>

    <div className="notifications-tabs" role="group" aria-label="Notification sections">
      <button aria-pressed={activeTab === "inbox"} className={activeTab === "inbox" ? "selected" : ""} onClick={() => { setActiveTab("inbox"); setAnnouncementNotice(""); }}>
        Inbox <span className="notifications-tab-count">{unreadCount}</span>
      </button>
      <button aria-pressed={activeTab === "announcements"} className={activeTab === "announcements" ? "selected" : ""} onClick={() => { setActiveTab("announcements"); setRecipientNotice(""); }}>
        Announcements {acknowledgementCount > 0 && <span className="notifications-tab-count">{acknowledgementCount} to acknowledge</span>}
      </button>
    </div>

    {activeTab === "inbox" ? <div className="notifications-content">
      <div className="notifications-toolbar" aria-label="Filter notifications">
        <div className="notifications-filters">
          {([
            ["all", "All"],
            ["unread", "Unread"],
            ["action", "Needs action"],
          ] as const).map(([value, label]) => <button key={value} className={filter === value ? "selected" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
        </div>
        <span className="notifications-result-count">{filteredItems.length} {filteredItems.length === 1 ? "notification" : "notifications"}</span>
      </div>

      {isAdmin && <details className="notification-recipient-controls">
        <summary>Manage leave alert recipients <span>{savedRecipients.length} selected</span></summary>
        <p>Choose who receives leave alerts. Manager and Leadership recipients only receive updates within their access scope.</p>
        <fieldset>
          <legend>Recipients</legend>
          {recipientOptions.map(option => <label key={option.name} className="notification-recipient-option">
            <input type="checkbox" checked={recipientDraft.includes(option.name)} onChange={() => toggleRecipient(option.name)} />
            <span><strong>{option.name}</strong><small>{option.role}</small></span>
          </label>)}
        </fieldset>
        <div className="notification-recipient-footer">
          <span>{recipientNotice && <span role="status">{recipientNotice}</span>}{recipientError && <span className="notification-error" role="alert">{recipientError}</span>}</span>
          <button className="button button-secondary" onClick={saveRecipients}>Save recipients</button>
        </div>
      </details>}

      <div className="notification-list">
        {filteredItems.map(item => {
          const isRead = readIds.includes(item.id);
          const isCompleted = completedIds.includes(item.id);
          return <article className={"notification-item" + (isRead ? "" : " is-unread")} key={item.id}>
            <span className={"notification-icon notification-icon-" + item.category.toLowerCase().replaceAll(" ", "-")}><Icon name={notificationIcon(item.category)} /></span>
            <div className="notification-copy">
              <div className="notification-title-row">
                <h2>{item.title}</h2>
                {!isRead && <span className="notification-unread-label"><span aria-hidden="true" />Unread</span>}
              </div>
              <p>{item.detail}</p>
              <div className="notification-meta"><span>{item.category}</span><span aria-hidden="true">·</span><time>{item.time}</time></div>
              {isCompleted && <span className="notification-completed">Acknowledged</span>}
            </div>
            <div className="notification-item-actions">
              {item.actionLabel && !isCompleted && <button className="notification-action" onClick={() => useNotificationAction(item)}>{item.actionLabel}<Icon name="arrow" /></button>}
              {!isRead && !item.actionLabel && <button className="notification-read-action" onClick={() => markRead(item.id)}>Mark as read</button>}
            </div>
          </article>;
        })}
        {filteredItems.length === 0 && <div className="notification-empty">
          <span className="notification-empty-icon"><Icon name="bell" /></span>
          <h2>{filter === "unread" ? "You’re all caught up" : filter === "action" ? "No actions are waiting" : "No notifications yet"}</h2>
          <p>{filter === "unread" ? "New updates will appear here when they arrive." : filter === "action" ? "There are no open reminders or requests for this view." : "Updates and reminders for your account will appear here."}</p>
          {filter !== "all" && <button className="button button-secondary" onClick={() => setFilter("all")}>Show all notifications</button>}
        </div>}
      </div>
      <p className="notifications-scope-note">Your inbox follows your account access and assigned reminders.</p>
    </div> : <div className="announcements-content">
      <div className="announcements-heading">
        <div><h2>Announcements</h2><p>Updates from the People team and workspace leaders.</p></div>
        {acknowledgementCount > 0 && <span className="announcement-pending">{acknowledgementCount} awaiting acknowledgement</span>}
      </div>

      {canPublish && <><button type="button" className="button button-primary" onClick={() => { setAnnouncementError(""); setAnnouncementNotice(""); setComposerOpen(true); }}>Publish an announcement</button>{composerOpen && <Modal labelledBy="announcement-compose-title" className="app-modal" onClose={() => setComposerOpen(false)}><section className="announcement-composer"><header><h2 id="announcement-compose-title">Publish an announcement</h2><button type="button" className="icon-button" aria-label="Close announcement form" onClick={() => setComposerOpen(false)}><Icon name="close" /></button></header>
        
        <form onSubmit={publishAnnouncement}>
          <div className="field"><label htmlFor="announcement-title">Title</label><input id="announcement-title" value={title} maxLength={90} onChange={event => { setTitle(event.target.value); setAnnouncementError(""); setAnnouncementNotice(""); }} placeholder="Write a clear title" required /></div>
          <div className="field"><label htmlFor="announcement-body">Message</label><textarea id="announcement-body" value={body} maxLength={900} rows={4} onChange={event => { setBody(event.target.value); setAnnouncementError(""); setAnnouncementNotice(""); }} placeholder="Share the information employees need" required /></div>
          <div className="announcement-publish-footer">
            <span>{announcementError && <span className="notification-error" role="alert">{announcementError}</span>}{announcementNotice && <span className="notification-success" role="status">{announcementNotice}</span>}</span>
            <button className="button button-primary" type="submit">Publish announcement <Icon name="arrow" /></button>
          </div>
        </form>
      </section></Modal>}</>}

      <div className="announcement-list">
        {announcements.map(item => <article className="announcement-item" key={item.id}>
          <div className="announcement-topline">
            <div className="announcement-author"><span className="announcement-author-avatar">PT</span><span><strong>{item.author}</strong><small>{item.time} · Everyone</small></span></div>
            {item.requiresAcknowledgement && <span className={item.acknowledged ? "announcement-ack-status is-done" : "announcement-ack-status"}>{item.acknowledged ? "Acknowledged" : "Acknowledgement required"}</span>}
          </div>
          <h3>{item.title}</h3>
          <p className="announcement-body">{item.body}</p>
          {item.requiresAcknowledgement && <div className="announcement-ack-row">
            <span>{item.acknowledged ? "Your acknowledgement has been recorded." : "Reminder active until you acknowledge this update."}</span>
            {!item.acknowledged && <button className="button button-primary" onClick={() => acknowledgeAnnouncement(item.id)}>Acknowledge</button>}
          </div>}
          <div className="announcement-actions">
            <button className="announcement-action" aria-pressed={item.reacted} onClick={() => toggleReaction(item.id)}>{item.reacted ? "Reacted" : "React"}</button>
            <button className="announcement-action" aria-haspopup="dialog" onClick={() => { setReplyOpenId(replyOpenId === item.id ? "" : item.id); setAnnouncements(current => current.map(row => row.id === item.id ? { ...row, read: true } : row)); }}>Reply{item.replies.length > 0 ? " (" + item.replies.length + ")" : ""}</button>
          </div>
          {replyOpenId === item.id && <Modal labelledBy={`announcement-reply-title-${item.id}`} className="app-modal-attendance" onClose={() => setReplyOpenId("")}><section className="announcement-replies"><header><h2 id={`announcement-reply-title-${item.id}`}>Replies</h2><button type="button" className="icon-button" aria-label="Close replies" onClick={() => setReplyOpenId("")}><Icon name="close" /></button></header>
            {item.replies.map((reply, index) => <div className="announcement-reply" key={item.id + "-reply-" + index}><strong>{reply.author}</strong><span>{reply.text}</span><time>{reply.time}</time></div>)}
            <form className="announcement-reply-form" onSubmit={event => submitReply(event, item.id)}>
              <label className="sr-only" htmlFor={"reply-" + item.id}>Reply to {item.title}</label>
              <input id={"reply-" + item.id} value={replyDrafts[item.id] || ""} maxLength={500} onChange={event => setReplyDrafts(current => ({ ...current, [item.id]: event.target.value }))} placeholder="Write a reply" required />
              <button className="button button-secondary" type="submit">Post reply</button>
            </form>
          </section></Modal>}
        </article>)}
      </div>
      <p className="notifications-scope-note">Announcements are visible to everyone. Required acknowledgements remain pending until recorded.</p>
    </div>}
  </section>;
}
