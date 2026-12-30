"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Globe,
  ShieldCheck,
  Route,
  Plus,
  Copy,
  Check,
  RefreshCw,
  Trash2,
  Loader2,
  AlertCircle,
  X,
} from "lucide-react";
import { useWorkspace } from "../../../context/WorkspaceContext";
import { apiClient } from "../../../lib/api-client";

export default function DomainsWorkspacePage() {
  const { currentWorkspace, channels } = useWorkspace();
  const workspaceId = currentWorkspace?.id;

  const [domains, setDomains] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newDomain, setNewDomain] = useState("");
  const [adding, setAdding] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Rule composer state
  const [ruleDomainId, setRuleDomainId] = useState<string | null>(null);
  const [ruleAddress, setRuleAddress] = useState("");
  const [ruleTargetType, setRuleTargetType] = useState<"CHANNEL" | "SHARED_INBOX">("CHANNEL");
  const [ruleTargetId, setRuleTargetId] = useState("");

  const loadDomains = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.listDomains(workspaceId);
      setDomains(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || "Failed to load domains");
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadDomains();
  }, [loadDomains]);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !newDomain.trim()) return;
    setAdding(true);
    setError(null);
    try {
      await apiClient.addDomain(workspaceId, newDomain.trim().toLowerCase());
      setNewDomain("");
      await loadDomains();
    } catch (err: any) {
      setError(err?.message || "Failed to add domain");
    } finally {
      setAdding(false);
    }
  };

  const handleVerify = async (domainId: string) => {
    if (!workspaceId) return;
    setVerifyingId(domainId);
    setError(null);
    try {
      await apiClient.verifyDomain(workspaceId, domainId);
      await loadDomains();
    } catch (err: any) {
      setError(err?.message || "DNS verification failed");
    } finally {
      setVerifyingId(null);
    }
  };

  const handleDeleteDomain = async (domainId: string) => {
    if (!workspaceId || !confirm("Remove this custom domain and all its routing rules?")) {
      return;
    }
    try {
      await apiClient.deleteDomain(workspaceId, domainId);
      await loadDomains();
    } catch (err: any) {
      setError(err?.message || "Failed to remove domain");
    }
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !ruleDomainId || !ruleAddress.trim()) return;
    const targetId =
      ruleTargetType === "CHANNEL"
        ? ruleTargetId || channels[0]?.id || "general"
        : "shared-inbox";
    try {
      await apiClient.addRoutingRule(workspaceId, ruleDomainId, {
        matchAddress: ruleAddress.trim().toLowerCase(),
        targetType: ruleTargetType,
        targetId,
      });
      setRuleDomainId(null);
      setRuleAddress("");
      await loadDomains();
    } catch (err: any) {
      setError(err?.message || "Failed to create routing rule");
    }
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  return (
    <div className="flex-1 h-full flex bg-slate-50 dark:bg-[#090D16] overflow-hidden">
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-14 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-sky-500" />
            <h1 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Custom Domains &amp; Routing
            </h1>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
              {currentWorkspace?.name || "Workspace"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void loadDomains()}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto space-y-6">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </span>
                <button type="button" onClick={() => setError(null)} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Add Domain Card */}
            <form
              onSubmit={handleAddDomain}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
            >
              <div className="flex-1">
                <input
                  type="text"
                  required
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="Enter your domain (e.g. acme.com)"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
              <button
                type="submit"
                disabled={adding || !newDomain.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {adding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Connect Domain
              </button>
            </form>

            {/* Domain List */}
            {loading && domains.length === 0 ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
              </div>
            ) : domains.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-2">
                <Globe className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  No custom domains connected yet
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Connect <code className="font-mono text-teal-600 dark:text-teal-400">@company.com</code> to verify MX/SPF/DKIM records and route inbound emails straight into channels or shared inboxes.
                </p>
              </div>
            ) : (
              domains.map((d) => {
                const records = Array.isArray(d.dkimRecordsJson) ? d.dkimRecordsJson : [];
                const isVerified = d.status === "VERIFIED";
                return (
                  <div
                    key={d.id}
                    className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5">
                        <ShieldCheck
                          className={`w-5 h-5 ${
                            isVerified ? "text-emerald-500" : "text-amber-500"
                          }`}
                        />
                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                          {d.domain}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            isVerified
                              ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                          }`}
                        >
                          {d.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleVerify(d.id)}
                          disabled={verifyingId === d.id}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-600 hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {verifyingId === d.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          Verify DNS
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDomain(d.id)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Delete domain"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* DNS Records Table */}
                    <div className="p-5 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Required DNS Records
                      </p>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                        {records.map((rec: any, idx: number) => {
                          const key = `${d.id}-${idx}`;
                          return (
                            <div
                              key={key}
                              className="p-3 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-3 text-[11px]"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  {rec.type}
                                </span>
                                <span className="font-mono text-slate-700 dark:text-slate-300 truncate">
                                  {rec.name}
                                </span>
                                <span className="font-mono text-slate-500 truncate max-w-xs">
                                  {rec.value}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(key, rec.value)}
                                className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer flex-shrink-0"
                                title="Copy DNS value"
                              >
                                {copiedKey === key ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Inbound Routing Rules */}
                    <div className="px-5 pb-5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <Route className="w-3.5 h-3.5" /> Inbound Routing Rules
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setRuleDomainId(d.id);
                            setRuleAddress(`support@${d.domain}`);
                            setRuleTargetId(channels[0]?.id || "");
                          }}
                          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                        >
                          + Add Rule
                        </button>
                      </div>

                      {d.routingRules?.length > 0 ? (
                        <div className="space-y-2">
                          {d.routingRules.map((rule: any) => (
                            <div
                              key={rule.id}
                              className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                            >
                              <span className="font-mono text-slate-800 dark:text-slate-200">
                                {rule.matchAddress} →{" "}
                                <strong className="text-teal-600 dark:text-teal-400">
                                  {rule.targetType}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void apiClient
                                    .deleteRoutingRule(workspaceId!, rule.id)
                                    .then(loadDomains)
                                }
                                className="text-rose-500 hover:underline text-[11px] cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400">
                          No routing rules yet — map aliases like support@{d.domain} to channels.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>

      {/* Add Routing Rule Modal */}
      {ruleDomainId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onClick={() => setRuleDomainId(null)}
        >
          <form
            onSubmit={handleAddRule}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Add Inbound Routing Rule
              </h3>
              <button
                type="button"
                onClick={() => setRuleDomainId(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="email"
              required
              value={ruleAddress}
              onChange={(e) => setRuleAddress(e.target.value)}
              placeholder="support@company.com"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            />
            <select
              value={ruleTargetType}
              onChange={(e) => setRuleTargetType(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="CHANNEL">Route to Channel</option>
              <option value="SHARED_INBOX">Route to Shared Team Inbox</option>
            </select>
            {ruleTargetType === "CHANNEL" && (
              <select
                value={ruleTargetId}
                onChange={(e) => setRuleTargetId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
              >
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    #{ch.name}
                  </option>
                ))}
              </select>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRuleDomainId(null)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-500 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
              >
                Save Rule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
