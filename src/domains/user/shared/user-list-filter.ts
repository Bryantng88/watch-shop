export const USER_LIST_STATUSES = ["ACTIVE", "INACTIVE", "ALL"] as const;
export type UserListStatus = (typeof USER_LIST_STATUSES)[number];

export function userListStatus(value: unknown): UserListStatus {
  return typeof value === "string" && USER_LIST_STATUSES.includes(value as UserListStatus)
    ? value as UserListStatus
    : "ACTIVE";
}

/** Directory visibility is separate from account permissions and saved history. */
export function userListActivityFilter(status: UserListStatus) {
  return status === "ALL" ? {} : { isActive: status === "ACTIVE" };
}
