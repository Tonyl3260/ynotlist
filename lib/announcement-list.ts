export interface Announcement {
  /** Never reuse or change one: it's how each user's read and deleted ones are remembered. */
  id: string;
  sentAt: string;
  text: string;
}

/**
 * Notifications for every user, newest last. They show up in the app when the
 * site is deployed, and are emailed by the next run of
 * scripts/send-notifications.ts, up to 3 days after `sentAt`.
 */
export const ANNOUNCEMENTS: Announcement[] = [];
