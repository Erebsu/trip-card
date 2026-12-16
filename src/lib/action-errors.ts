/** Maps PostgREST / PostgreSQL error codes from our RPCs and policies to user text. */
export function dbErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  switch (error?.code) {
    case "P0001":
      return error.message?.includes("card limit") ? "每个账号最多 50 张卡片。" : "操作被拒绝。";
    case "P0002":
      return "没有找到，或你没有权限。";
    case "42501":
      return "你没有权限执行这个操作。";
    case "23514":
      return "内容不符合要求，请检查后再试。";
    case "28000":
      return "登录已过期，请重新登录。";
    case "22P02":
      return "参数不正确。";
    default:
      return "操作失败，请稍后再试。";
  }
}
