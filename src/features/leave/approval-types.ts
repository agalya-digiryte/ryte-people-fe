export type ApprovalRule = {
  first: string;
  second: string;
};

export const initialApprovalRule: ApprovalRule = {
  first: "",
  second: "",
};

export function approverChain(rule: ApprovalRule) {
  return [rule.first, rule.second].filter((name, index, names) => Boolean(name) && names.indexOf(name) === index);
}
