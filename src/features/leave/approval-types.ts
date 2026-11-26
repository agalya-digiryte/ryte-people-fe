export type ApprovalRule = {
  first: string;
  second: string;
};

export const initialApprovalRule: ApprovalRule = {
  first: "Jordan Morgan",
  second: "Sam Kim",
};

export function approverChain(rule: ApprovalRule) {
  return [rule.first, rule.second].filter((name, index, names) => Boolean(name) && names.indexOf(name) === index);
}
