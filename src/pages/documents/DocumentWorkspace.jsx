import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  FileText,
  ListChecks,
  Save,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { SectionSkeleton } from '../../components/ui/SectionSkeleton';
import { Button } from '../../components/ui/Button';
import { LetterRecipients } from './LetterRecipients';
import { DocumentBlocks, letterFromHtml } from '../talent/DocumentBlocks';
import {
  fromDraft,
  withMissingFields,
  artworkNodes,
} from '../../../shared/documentWorkspace.mjs';
import {
  documentFields,
  mergeContent,
  documentText,
} from '../../../shared/lifecycleDocuments.mjs';
import { documentVaultApi } from '../../lib/documentVaultApi';
import { companyRequest } from '../../lib/companyAuth';
import { wordDocument, downloadWord } from '../../lib/documentExport';
import '../talent/LifecycleDocuments.scss';
import './DocumentWorkspace.scss';

const empty = { type: 'doc', content: [] };

const TEMPLATE_PROMPT =
  'Turn this letter into a reusable company template. Remove all recipient-specific names, dates, salaries and employment terms. Use {{employee_name}}, {{employee_code}}, {{designation}}, {{department}}, {{joining_date}}, {{employment_type}} and named placeholders for all other recipient-specific facts. Preserve company details and standard wording. Do not fill the template for a specific person.';

export function DocumentWorkspace({ doc, onClose, onSaved, onDownload }) {
  const [parts, setParts] = useState({ header: empty, footer: empty, branding: {} });
  const [body, setBody] = useState(empty);
  const [title, setTitle] = useState(doc.title);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [url, setUrl] = useState('');
  const [aiUsed, setAiUsed] = useState(false);
  const [activeTab, setActiveTab] = useState('ai');

  const live = useRef(true);
  const pending = useRef(null);
  const chatEndRef = useRef(null);

  const word =
    /docx$/i.test(doc.file_name || '') || doc.format?.toUpperCase() === 'DOCX';
  const pdf =
    doc.content_type === 'application/pdf' || doc.format?.toUpperCase() === 'PDF';
  const content = { mode: 'custom', ...parts, body };

  useEffect(() => {
    live.current = true;
    const controller = new AbortController();
    let objectUrl;

    (async () => {
      try {
        const blob = await documentVaultApi.file(doc, controller.signal);
        if (word && doc.editor_content) {
          if (live.current) {
            setBody(doc.editor_content.body);
            setParts({
              header: doc.editor_content.header || empty,
              footer: doc.editor_content.footer || empty,
              branding: doc.editor_content.branding || {},
            });
          }
        } else if (word) {
          const [{ default: mammoth }, { default: purify }] = await Promise.all([
            import('mammoth/mammoth.browser.js'),
            import('dompurify'),
          ]);
          const result = await mammoth.convertToHtml(
            { arrayBuffer: await blob.arrayBuffer() },
            { externalFileAccess: false }
          );
          if (live.current) {
            setBody(
              letterFromHtml(
                purify.sanitize(result.value, { USE_PROFILES: { html: true } })
              )
            );
          }
        } else {
          objectUrl = URL.createObjectURL(blob);
          if (live.current) setUrl(objectUrl);
        }
      } catch (err) {
        if (live.current) setError(err.message);
      } finally {
        if (live.current) setLoading(false);
      }
    })();

    return () => {
      live.current = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doc.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  function close() {
    if (busy) return;
    if (dirty && !window.confirm('Leave this document without saving your changes?')) {
      return;
    }
    onClose();
  }

  async function save() {
    setBusy('Saving');
    setError('');
    try {
      const { Packer } = await import('docx');
      const blob = await Packer.toBlob(wordDocument(content, true));
      const saved = await documentVaultApi.upload(
        {
          title,
          category: doc.category || doc.doc_type || 'General',
          description: `Revised draft of ${doc.title}; requires approval.`,
          draft: 'true',
          origin: aiUsed ? 'ai' : doc.origin || 'human',
          version: 'Draft',
          delivery: doc.delivery,
          applicable_departments: JSON.stringify(doc.applicable_departments || []),
          source_document_id: doc.source_document_id,
          editor_content: JSON.stringify(content),
        },
        new File([blob], 'revised-letter.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        }),
        doc.userid
      );
      if (live.current) {
        setDirty(false);
        setMessages((old) => [
          ...old,
          { text: 'Revised draft saved. The original document is retained.' },
        ]);
        onSaved?.(saved);
        window.dispatchEvent(new Event('aster-vault-saved'));
      }
    } catch (err) {
      if (live.current) setError(err.message);
    } finally {
      if (live.current) setBusy('');
    }
  }

  async function ask(e, skip = false, instructionText) {
    e?.preventDefault();
    if (busy || (!prompt.trim() && !skip && !instructionText)) return;

    setBusy('Aster is revising');
    setError('');
    const instruction =
      instructionText || (skip ? 'Skip missing details' : prompt.trim());
    setPrompt('');
    setMessages((old) => [...old, { role: 'user', text: instruction }]);

    try {
      const result = await companyRequest('/documents/assistant/help', {
        token: localStorage.getItem('pulse_hrms_token'),
        method: 'POST',
        body: JSON.stringify({
          prompt: instruction,
          userid: doc.userid,
          previousText: documentText({ ...content, body: withMissingFields(body) }),
          skipMissing: skip,
        }),
      });
      if (!live.current) return;

      if (result.pending) {
        setAiUsed(true);
        pending.current = result.pending;
        const next = fromDraft(result.pending.text);
        const images = artworkNodes(body);
        setBody({
          type: 'doc',
          content: [
            ...(images.length ? [images[0]] : []),
            {
              type: 'heading',
              attrs: { level: 1 },
              content: [{ type: 'text', text: result.pending.title }],
            },
            ...next.content,
            ...images.slice(1),
          ],
        });
        setTitle(result.pending.title);
        setDirty(true);
      }

      if (result.kind === 'message') {
        setMessages((old) => [...old, { text: result.text }]);
      } else {
        setAiUsed(true);
        pending.current = null;
        const next = fromDraft(result.text);
        const images = artworkNodes(body);
        setBody({
          type: 'doc',
          content: [
            ...(images.length ? [images[0]] : []),
            {
              type: 'heading',
              attrs: { level: 1 },
              content: [{ type: 'text', text: result.title }],
            },
            ...next.content,
            ...images.slice(1),
          ],
        });
        setTitle(result.title);
        setDirty(true);
        setMessages((old) => [
          ...old,
          {
            text: 'Letter updated on the page. Review the changes and fill any remaining fields before saving.',
            applied: true,
          },
        ]);
      }
    } catch (err) {
      if (live.current) setError(err.message);
    } finally {
      if (live.current) setBusy('');
    }
  }

  function handlePromptKeyDown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      ask(e);
    }
  }

  const fields = documentFields(content);
  const missingFieldCount = fields.filter((f) => !String(f.value || '').trim()).length;

  const tabs = [
    { id: 'ai', label: 'Aster AI', icon: Sparkles },
    {
      id: 'fields',
      label: 'Fields',
      icon: ListChecks,
      badge: missingFieldCount || fields.length || null,
      badgeTone: missingFieldCount > 0 ? 'warning' : 'neutral',
    },
    ...(!doc.userid ? [{ id: 'recipients', label: 'Recipients', icon: Users }] : []),
    { id: 'details', label: 'Details', icon: FileText },
  ];

  return (
    <section className="document-workspace">
      <header className="document-workspace-header">
        <div className="document-workspace-header-left">
          <Button
            icon={ArrowLeft}
            variant="outline"
            size="sm"
            disabled={!!busy}
            onClick={close}
          >
            Library
          </Button>

          <div className="document-workspace-title-group">
            <div className="document-workspace-title-row">
              <h2>{title || 'Untitled document'}</h2>
              <span className={`document-status-pill ${dirty ? 'is-dirty' : 'is-saved'}`}>
                <span className="document-status-dot" />
                {dirty ? 'Unsaved changes' : 'Saved'}
              </span>
            </div>
            <p className="document-workspace-meta">
              <span>{doc.category || doc.doc_type || 'General'}</span>
              <span className="meta-divider" aria-hidden="true">•</span>
              <span>{doc.uploaded_by || 'Company document'}</span>
              {doc.format && (
                <>
                  <span className="meta-divider" aria-hidden="true">•</span>
                  <span className="meta-format">{doc.format.toUpperCase()}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="document-workspace-actions">
          <Button
            icon={Download}
            variant="outline"
            disabled={!!busy || loading}
            onClick={async () => {
              try {
                if (word) await downloadWord(content, title, dirty);
                else await onDownload(doc);
              } catch (err) {
                setError(err.message);
              }
            }}
          >
            Download
          </Button>
          {word && (
            <Button
              icon={Save}
              loading={busy === 'Saving'}
              disabled={loading || !!busy || !dirty}
              onClick={save}
            >
              Save revised draft
            </Button>
          )}
        </div>
      </header>

      {error && (
        <div role="alert" className="vault-error document-workspace-alert">
          <AlertCircle size={16} />
          <span>{error}</span>
          <button
            type="button"
            className="alert-dismiss"
            aria-label="Dismiss error"
            onClick={() => setError('')}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="workspace-grid document-workspace-grid">
        <main
          className={`document-workspace-paper ${
            busy && busy !== 'Saving' ? 'is-generating' : ''
          }`}
          aria-busy={!!busy}
        >
          <SectionSkeleton loading={loading}>
            {loading ? (
              <p role="status" className="document-workspace-loading">
                Loading document...
              </p>
            ) : word ? (
              <div className="document-workspace-sheet-wrap">
                {parts.branding.logo && (
                  <img
                    className="document-workspace-logo"
                    src={parts.branding.logo.src}
                    width={parts.branding.logo.width}
                    height={parts.branding.logo.height}
                    alt="Company logo"
                  />
                )}
                <DocumentBlocks
                  label="Letter"
                  custom
                  content={body}
                  readOnly={!!busy}
                  onError={setError}
                  onChange={(value) => {
                    setBody(value);
                    setDirty(true);
                  }}
                />
                {parts.branding.signature && (
                  <img
                    className="document-workspace-signature"
                    src={parts.branding.signature.src}
                    width={parts.branding.signature.width}
                    height={parts.branding.signature.height}
                    alt="Authorized signature"
                  />
                )}
              </div>
            ) : pdf ? (
              <iframe src={url} title={title} />
            ) : doc.content_type?.startsWith('image/') ? (
              <img className="document-workspace-preview-img" src={url} alt={title} />
            ) : (
              <div className="document-workspace-fallback">
                <FileText size={32} />
                <p>This file cannot be previewed directly. Download it to view in its original format.</p>
              </div>
            )}
          </SectionSkeleton>
        </main>

        <aside className="document-workspace-sidebar">
          {word ? (
            <div className="document-inspector">
              <nav className="document-inspector-tabs" role="tablist" aria-label="Document tools">
                {tabs.map(({ id, label, icon: Icon, badge, badgeTone }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === id}
                    className={`inspector-tab ${activeTab === id ? 'is-active' : ''}`}
                    onClick={() => setActiveTab(id)}
                  >
                    <Icon size={15} />
                    <span>{label}</span>
                    {badge !== null && badge !== undefined && (
                      <span className={`tab-badge is-${badgeTone}`}>{badge}</span>
                    )}
                  </button>
                ))}
              </nav>

              <div className="document-inspector-body">
                {/* Aster AI Tab */}
                <section
                  role="tabpanel"
                  hidden={activeTab !== 'ai'}
                  className="document-workspace-chat"
                >
                  <div className="chat-header">
                    <div className="chat-header-title">
                      <span className="chat-sparkle-badge">
                        <Sparkles size={14} />
                      </span>
                      <div>
                        <h3>Aster AI</h3>
                        <p>Describe edits to revise this letter directly.</p>
                      </div>
                    </div>

                    {!doc.userid && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!!busy}
                        onClick={() => ask(null, false, TEMPLATE_PROMPT)}
                      >
                        Convert to reusable template
                      </Button>
                    )}
                  </div>

                  <div className="chat-thread" aria-live="polite">
                    {!messages.length && !busy && (
                      <div className="chat-empty">
                        <p>
                          Ask Aster to adjust tone, add joining dates, update compensation
                          terms, or standardize wording.
                        </p>
                      </div>
                    )}
                    {messages.map((m, i) => (
                      <div
                        key={i}
                        className={`chat-bubble ${
                          m.role === 'user' ? 'is-user' : 'is-assistant'
                        } ${m.applied ? 'is-applied' : ''}`}
                      >
                        <p>{m.text}</p>
                      </div>
                    ))}
                    {busy && (
                      <div role="status" className="chat-bubble is-assistant document-workspace-thinking">
                        <span className="thinking-dots" aria-hidden="true">
                          <span />
                          <span />
                          <span />
                        </span>
                        <span>{busy}...</span>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form className="chat-composer" onSubmit={ask}>
                    <textarea
                      aria-label="Ask Aster to change the letter"
                      rows={3}
                      maxLength={3000}
                      value={prompt}
                      disabled={!!busy}
                      onKeyDown={handlePromptKeyDown}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Add the joining date, adjust wording, or specify missing terms..."
                    />
                    <div className="chat-composer-footer">
                      <span className="composer-hint">Ctrl + Enter to send</span>
                      <div className="composer-actions">
                        {pending.current && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!!busy}
                            onClick={() => ask(null, true)}
                          >
                            Skip missing
                          </Button>
                        )}
                        <Button
                          type="submit"
                          size="sm"
                          icon={Send}
                          disabled={!!busy || !prompt.trim()}
                        >
                          Update
                        </Button>
                      </div>
                    </div>
                  </form>
                </section>

                {/* Required Fields Tab */}
                <section
                  role="tabpanel"
                  hidden={activeTab !== 'fields'}
                  className="inspector-panel"
                >
                  <div className="panel-intro">
                    <h3>Required information</h3>
                    <p>
                      {fields.length
                        ? 'Fill in placeholders below to update the document automatically.'
                        : 'No unfilled placeholders detected in this document.'}
                    </p>
                  </div>
                  {fields.length ? (
                    <div className="fields-list">
                      {fields.map((field) => (
                        <label key={field.key} className="field-control">
                          <span>{field.label}</span>
                          <input
                            type={/date/.test(field.key) ? 'date' : 'text'}
                            value={field.value}
                            disabled={!!busy}
                            placeholder={`Enter ${field.label.toLowerCase()}`}
                            onChange={(e) => {
                              setBody(
                                mergeContent(content, { [field.key]: e.target.value }).body
                              );
                              setDirty(true);
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div className="panel-empty">
                      <p>
                        Edit the letter directly on the canvas, or switch to{' '}
                        <strong>Aster AI</strong> to add dates, employment terms, or custom
                        placeholders.
                      </p>
                    </div>
                  )}
                </section>

                {/* Recipients Tab */}
                {!doc.userid && (
                  <section
                    role="tabpanel"
                    hidden={activeTab !== 'recipients'}
                    className="inspector-panel"
                  >
                    <LetterRecipients
                      doc={doc}
                      content={content}
                      disabled={loading || !!busy}
                      onSaved={onSaved}
                      onBusy={(value) => setBusy(value ? 'Generating employee copies' : '')}
                    />
                  </section>
                )}

                {/* Details Tab */}
                <section
                  role="tabpanel"
                  hidden={activeTab !== 'details'}
                  className="inspector-panel"
                >
                  <div className="panel-intro">
                    <h3>Document details</h3>
                  </div>
                  <label className="field-control">
                    <span>Letter title</span>
                    <input
                      value={title}
                      disabled={!word || !!busy}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        setDirty(true);
                      }}
                    />
                  </label>
                  {doc.description && (
                    <div className="detail-block">
                      <span className="detail-label">Description</span>
                      <p>{doc.description}</p>
                    </div>
                  )}
                  <p className="detail-note">
                    Word content is editable. Complex layouts and Word headers or footers
                    may differ slightly on import.
                  </p>
                </section>
              </div>
            </div>
          ) : (
            <section className="document-inspector inspector-panel">
              <div className="panel-intro">
                <h3>Document details</h3>
              </div>
              <label className="field-control">
                <span>Document title</span>
                <input value={title} disabled />
              </label>
              {doc.description && (
                <div className="detail-block">
                  <span className="detail-label">Description</span>
                  <p>{doc.description}</p>
                </div>
              )}
              <p className="detail-note">
                Read-only preview. Download the file to view or edit it locally.
              </p>
            </section>
          )}
        </aside>
      </div>
    </section>
  );
}