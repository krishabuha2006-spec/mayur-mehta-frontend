import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileCheck2,
  Clock,
  CheckCircle,
  AlertTriangle,
  Download,
  MessageSquare,
  Eye,
  Plus,
  Layers,
  FileSignature,
  FileEdit,
  FolderGit2,
  Bell,
  Ban,
  RotateCcw,
  Send,
  History,
  MoreVertical
} from 'lucide-react';
import { Button } from '../../components/common/Button/Button';
import { Badge } from '../../components/common/Badge/Badge';
import { Dropdown } from '../../components/common/Dropdown/Dropdown';
import { Modal } from '../../components/common/Modal/Modal';
import { Select } from '../../components/common/Select/Select';
import { DatePicker } from '../../components/common/DatePicker/DatePicker';
import { EmptyState } from '../../components/common/EmptyState/EmptyState';
import { Toast } from '../../components/common/Toast/Toast';
import { extractErrorMessage } from '../../utils/errorHandler';
import { formatDate } from '../../utils/formatDate';
import { approvalService } from '../../services/approvalService';
import { projectService } from '../../services/projectService';
import { directoryService } from '../../services/directoryService';
import { driveService } from '../../services/driveService';
import { drawingService } from '../../services/drawingService';
import { useAuth } from '../../hooks/useAuth';
import { useConfirm } from '../../context/ConfirmationContext';
import './ApprovalsPage.css';

export function ApprovalsPage() {
  const confirm = useConfirm();
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const [approvals, setApprovals] = useState([]);
  const [summaryStats, setSummaryStats] = useState(null);
  const [selectedProjectFilter, setSelectedProjectFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(tabParam === 'approvals' ? 'pending' : (tabParam || 'pending'));
  const [revisionModalOpen, setRevisionModalOpen] = useState(false);
  const [newRequestModalOpen, setNewRequestModalOpen] = useState(false);
  const [selectedApp, setSelectedApp] = useState(null);
  const [revisionNotes, setRevisionNotes] = useState('');
  const [projectsList, setProjectsList] = useState([]);
  const [clientsList, setClientsList] = useState([]);
  const [linkClientId, setLinkClientId] = useState('');
  const [clientLinkRequired, setClientLinkRequired] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailApproval, setDetailApproval] = useState(null);
  const [detailEvents, setDetailEvents] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [staffCommentInputs, setStaffCommentInputs] = useState({});
  const [behalfRemarks, setBehalfRemarks] = useState({});
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // New Request Form State
  const [newRequestForm, setNewRequestForm] = useState({
    projectId: '',
    projectName: '',
    fileId: '',
    drawingId: '',
    versionId: '',
    title: '',
    drawingNo: '',
    version: 'R1',
    type: 'DRAWING',
    clientName: '',
    dueDate: '',
    notes: ''
  });
  const [projectFiles, setProjectFiles] = useState([]);
  const [filesLoading, setFilesLoading] = useState(false);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam === 'approvals' ? 'pending' : tabParam);
    }
  }, [tabParam]);

  // Load selectable project drawings & files when the New Request modal is open
  useEffect(() => {
    if (!newRequestModalOpen || !newRequestForm.projectId) {
      return;
    }
    let active = true;
    setFilesLoading(true);
    Promise.allSettled([
      drawingService.getProjectDrawings(newRequestForm.projectId, { limit: 100 }),
      driveService.browse({ projectId: newRequestForm.projectId }),
      driveService.search({ projectId: newRequestForm.projectId, limit: 100 })
    ])
      .then(([dwgRes, browseRes, searchRes]) => {
        if (!active) return;
        const map = new Map();
        const addFile = (opt) => {
          const fid = opt?.fileId;
          if (!fid || !/^[0-9a-fA-F]{24}$/.test(String(fid))) return;
          if (!map.has(String(fid))) {
            map.set(String(fid), opt);
          }
        };

        if (dwgRes.status === 'fulfilled') {
          const dwgItems = Array.isArray(dwgRes.value)
            ? dwgRes.value
            : (dwgRes.value?.items || dwgRes.value?.data || []);
          dwgItems.forEach((d) => {
            const ver = d?.currentVersion || d?.latestVersion || {};
            const fid = ver?.primaryFileId || d?.primaryFileId || d?.fileId;
            addFile({
              fileId: fid,
              drawingId: d?._id || d?.id || '',
              versionId: ver?._id || ver?.id || d?.currentVersionId || '',
              drawingNo: d?.sheetNumber || d?.drawingNo || d?.code || '',
              label: `${d?.sheetNumber || d?.code ? `[${d.sheetNumber || d.code}] ` : ''}${d?.title || d?.name || 'Drawing'} (Drawing)`,
              title: d?.title || d?.name || ''
            });
          });
        }

        const rawFiles = [];
        if (browseRes.status === 'fulfilled' && Array.isArray(browseRes.value?.files)) {
          rawFiles.push(...browseRes.value.files);
        }
        if (searchRes.status === 'fulfilled' && Array.isArray(searchRes.value?.files)) {
          rawFiles.push(...searchRes.value.files);
        }
        rawFiles.forEach((f) => {
          const fid = f?._id || f?.id;
          addFile({
            fileId: fid,
            drawingId: '',
            versionId: '',
            drawingNo: '',
            label: f?.originalName || f?.name || 'Project File',
            title: (f?.originalName || f?.name || '').replace(/\.[^/.]+$/, '')
          });
        });

        const opts = Array.from(map.values());
        setProjectFiles(opts);
        setNewRequestForm((prev) => {
          if (prev.fileId && opts.some((o) => String(o.fileId) === String(prev.fileId))) {
            return prev;
          }
          const first = opts[0];
          return first
            ? { ...prev, fileId: first.fileId, drawingId: first.drawingId, versionId: first.versionId }
            : { ...prev, fileId: '', drawingId: '', versionId: '' };
        });
      })
      .finally(() => {
        if (active) setFilesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [newRequestModalOpen, newRequestForm.projectId]);

  const fetchApprovals = useCallback(async () => {
    if (authLoading || !isAuthenticated) return;
    setLoading(true);
    try {
      const params = selectedProjectFilter !== 'ALL' ? { projectId: selectedProjectFilter } : {};
      const [list, summary] = await Promise.all([
        approvalService.getApprovals(params),
        approvalService.getSummary(params)
      ]);
      setApprovals(Array.isArray(list) ? list : []);
      if (summary) setSummaryStats(summary);
    } catch (err) {
      console.warn('Approvals fetch error:', err?.message);
      setApprovals([]);
    } finally {
      setLoading(false);
    }
  }, [authLoading, isAuthenticated, selectedProjectFilter]);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  // Load project options for the new request modal
  useEffect(() => {
    if (authLoading || !isAuthenticated) return;
    const loadProjects = async () => {
      try {
        const [res, clientsRes] = await Promise.allSettled([
          projectService.getProjects({ limit: 50 }),
          directoryService.getClients({ limit: 100 })
        ]);
        const list = res.status === 'fulfilled'
          ? (Array.isArray(res.value) ? res.value : (res.value?.data || []))
          : [];
        const cList = clientsRes.status === 'fulfilled' && Array.isArray(clientsRes.value)
          ? clientsRes.value
          : [];
        setProjectsList(list);
        setClientsList(cList);
        if (list.length > 0 && !newRequestForm.projectId) {
          const first = list[0];
          setNewRequestForm((prev) => ({
            ...prev,
            projectId: first.id || first._id,
            projectName: first.name || first.title,
            clientName: first.client?.name || first.clientName || 'Private Client'
          }));
        }
      } catch (err) {
        console.warn('Projects lookup error in approvals:', err?.message);
      }
    };
    loadProjects();
  }, [authLoading, isAuthenticated]);

  const filtered = approvals.filter((item) => {
    const status = item.status || '';
    if (activeTab === 'pending') return status.includes('Pending') || status.includes('Review');
    if (activeTab === 'revisions') return status.includes('Revision') || status.includes('Changes');
    if (activeTab === 'approved') return status.includes('Approved');
    return true;
  });

  const handleOpenDetail = async (item) => {
    setDetailApproval(item);
    setDetailEvents([]);
    setDetailModalOpen(true);
    if (!item?.isClientApproval || !item?.approvalId) return;
    setDetailLoading(true);
    try {
      const [fresh, events] = await Promise.all([
        approvalService.getApprovalById(item.approvalId).catch(() => item),
        approvalService.getApprovalEvents(item.approvalId).catch(() => [])
      ]);
      if (fresh) setDetailApproval(fresh);
      setDetailEvents(Array.isArray(events) ? events : []);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleRemindClient = async (item) => {
    if (!item?.approvalId) return;
    try {
      await approvalService.remindApproval(item.approvalId);
      showToast(`Reminder sent to client for ${item.drawingNo || item.title}.`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to send client reminder'), 'error');
    }
  };

  const handleWithdraw = async (item) => {
    if (!item?.approvalId) return;
    const ok = await confirm({
      title: 'Withdraw Approval Request?',
      message: `Withdraw approval request "${item.title}"?`,
      confirmText: 'Withdraw',
      variant: 'danger'
    });
    if (!ok) return;
    try {
      await approvalService.withdrawApproval(item.approvalId, 'Withdrawn by firm team');
      showToast('Approval request withdrawn.');
      fetchApprovals();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to withdraw request'), 'error');
    }
  };

  const handleDecisionOnBehalf = async (itemId, decision) => {
    if (!detailApproval?.approvalId || !itemId) return;
    try {
      const comment = behalfRemarks[itemId] || '';
      await approvalService.decisionOnBehalf(detailApproval.approvalId, itemId, { decision, comment });
      setBehalfRemarks((p) => ({ ...p, [itemId]: '' }));
      showToast(`Recorded "${decision}" on behalf of client.`);
      await Promise.all([handleOpenDetail(detailApproval), fetchApprovals()]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to record client decision'), 'error');
    }
  };

  const handleReopenItem = async (itemId) => {
    if (!detailApproval?.approvalId || !itemId) return;
    try {
      await approvalService.reopenApprovalItem(detailApproval.approvalId, itemId);
      showToast('Approval item reopened for review.');
      await Promise.all([handleOpenDetail(detailApproval), fetchApprovals()]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reopen approval item'), 'error');
    }
  };

  const handleAddStaffComment = async (itemId) => {
    const text = (staffCommentInputs[itemId] || '').trim();
    if (!detailApproval?.approvalId || !itemId || !text) return;
    try {
      await approvalService.addStaffComment(detailApproval.approvalId, itemId, text);
      setStaffCommentInputs((p) => ({ ...p, [itemId]: '' }));
      showToast('Staff comment added.');
      await handleOpenDetail(detailApproval);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to post staff comment'), 'error');
    }
  };

  const handleApprove = async (item) => {
    try {
      await approvalService.approveDrawing(item);
      showToast(`${item.drawingNo || 'Drawing'} approved and sealed.`);
      await fetchApprovals();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to approve drawing'), 'error');
    }
  };

  const openRevisionModal = (item) => {
    setSelectedApp(item);
    setRevisionModalOpen(true);
  };

  const handleRevisionSubmit = async (e) => {
    e.preventDefault();
    if (!selectedApp) return;
    try {
      await approvalService.requestRevision(selectedApp, revisionNotes);
      showToast(`Revision requested for ${selectedApp.drawingNo || 'drawing'}.`);
      setRevisionModalOpen(false);
      setRevisionNotes('');
      await fetchApprovals();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to request revision'), 'error');
    }
  };

  const handleNewRequestSubmit = async (e) => {
    e.preventDefault();
    if (!newRequestForm.projectId) {
      showToast('Please select an architectural project.', 'error');
      return;
    }
    if (!newRequestForm.title.trim()) {
      showToast('Please enter a Drawing Sheet Title.', 'error');
      return;
    }
    const needsFile = ['DRAWING', 'FILE'].includes(String(newRequestForm.type || 'DRAWING').toUpperCase());
    if (needsFile && !newRequestForm.fileId) {
      showToast('Please select a Drawing / File to submit for approval (upload one in Project Drive first).', 'error');
      return;
    }
    setSubmitLoading(true);
    try {
      const selectedProj = projectsList.find((p) => (p.id || p._id) === newRequestForm.projectId);
      const hasLinkedClient = Boolean(selectedProj?.clientId || selectedProj?.linkedClientId || selectedProj?.directoryClientId);
      if ((!hasLinkedClient || clientLinkRequired) && linkClientId) {
        await directoryService.linkProjectClient(newRequestForm.projectId, linkClientId, false);
        setProjectsList((prev) => prev.map((p) => ((p.id || p._id) === newRequestForm.projectId ? { ...p, clientId: linkClientId } : p)));
        setClientLinkRequired(false);
      }
      const isRevision = newRequestForm.type === 'REVISION';
      const itemPayload = {
        ...(newRequestForm.fileId ? { fileId: newRequestForm.fileId } : {}),
        ...(newRequestForm.drawingId && newRequestForm.versionId
          ? { drawingId: newRequestForm.drawingId, versionId: newRequestForm.versionId }
          : {}),
        title: newRequestForm.title.trim(),
        ...(newRequestForm.drawingNo.trim() ? { drawingNo: newRequestForm.drawingNo.trim() } : {}),
        version: newRequestForm.version || 'R1',
        ...(newRequestForm.notes.trim() ? { note: newRequestForm.notes.trim() } : {})
      };
      const created = await approvalService.createApprovalRequest({
        ...newRequestForm,
        items: [itemPayload],
        projectName: selectedProj?.name || selectedProj?.title || newRequestForm.projectName,
        clientName: newRequestForm.clientName.trim() || selectedProj?.client?.name || selectedProj?.clientName || 'Client',
        submittedBy: user?.displayName || user?.name || 'Studio Architect',
        isRevision
      });

      setApprovals((prev) => [created, ...prev]);
      setNewRequestModalOpen(false);
      setLinkClientId('');
      setNewRequestForm({
        projectId: projectsList[0]?.id || projectsList[0]?._id || '',
        projectName: projectsList[0]?.name || projectsList[0]?.title || '',
        fileId: '',
        drawingId: '',
        versionId: '',
        title: '',
        drawingNo: '',
        version: 'R1',
        type: 'DRAWING',
        clientName: projectsList[0]?.client?.name || projectsList[0]?.clientName || '',
        dueDate: '',
        notes: ''
      });
      if (isRevision) {
        setActiveTab('revisions');
        setSearchParams({ tab: 'revisions' });
      } else {
        setActiveTab('pending');
        setSearchParams({ tab: 'pending' });
      }
      showToast(`${isRevision ? 'Revision' : 'Approval'} request submitted to database.`);
    } catch (err) {
      const code = err?.response?.data?.error?.code;
      if (code === 'CLIENT_NOT_LINKED') {
        setClientLinkRequired(true);
        showToast('Project has no linked Directory Client. Please select a Client below to link and submit.', 'error');
      } else {
        showToast(extractErrorMessage(err, 'Failed to submit approval request'), 'error');
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const getEmptyStateDetails = () => {
    if (activeTab === 'revisions') {
      return {
        icon: FileEdit,
        title: 'No Pending Drawing Revisions',
        message: 'All architectural revisions, client markups, and structural modifications are up to date.',
        actionText: 'Request Drawing Revision'
      };
    }
    if (activeTab === 'approved') {
      return {
        icon: CheckCircle,
        title: 'No Approved & Sealed Drawings',
        message: 'Drawings approved by the client or principal architect with official seal will appear here.',
        actionText: 'Submit Approval Request'
      };
    }
    if (activeTab === 'all') {
      return {
        icon: Layers,
        title: 'No Approval Requests on Record',
        message: 'Submit working drawings, MEP sets, or structural packages for client or principal sign-off.',
        actionText: 'New Approval Request'
      };
    }
    return {
      icon: FileSignature,
      title: 'No Drawings Pending Approval',
      message: 'There are currently no drawing sheets waiting for client sign-off or structural clearance.',
      actionText: 'Submit Drawing for Approval'
    };
  };

  const emptyDetails = getEmptyStateDetails();

  return (
    <div className="approvals-page-container">
      {toast && (
        <div style={{ position: 'fixed', top: '24px', right: '24px', zIndex: 999999 }}>
          <Toast type={toast.type} message={toast.message} onClose={() => setToast(null)} />
        </div>
      )}
      <div className="approvals-header-row">
        <div>
          <h1 className="approvals-heading">Pending Requests &amp; Approvals</h1>
          <p className="approvals-subheading">Manage client sign-offs, drawing revisions, and municipal clearances</p>
        </div>

        <Button
          variant="primary"
          icon={Plus}
          onClick={() => setNewRequestModalOpen(true)}
          size="sm"
        >
          New Request
        </Button>
      </div>

      {/* Dedicated Single-Row Toolbar: Filter Tabs + Project Filter + Overdue indicator */}
      <div className="approvals-toolbar-row">
        <div className="approvals-tabs-container">
          {[
            { id: 'pending', label: 'Approvals', count: approvals.filter((a) => (a.status || '').includes('Pending') || (a.status || '').includes('Review')).length },
            { id: 'revisions', label: 'Revisions', count: approvals.filter((a) => (a.status || '').includes('Revision')).length },
            { id: 'all', label: 'All Requests', count: approvals.length },
            { id: 'approved', label: 'Approved & Sealed', count: approvals.filter((a) => (a.status || '').includes('Approved')).length }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`approvals-tab-pill ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => {
                setActiveTab(tab.id);
                setSearchParams({ tab: tab.id });
              }}
            >
              <span>{tab.label}</span>
              <span className="approvals-tab-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="approvals-toolbar-right">
          {(summaryStats?.overdue ?? summaryStats?.overdueCount ?? 0) > 0 && (
            <button
              type="button"
              className="approvals-overdue-chip"
              onClick={() => { setActiveTab('all'); setSearchParams({ tab: 'all' }); }}
              title="View overdue requests"
            >
              <AlertTriangle size={13} />
              <span>{summaryStats?.overdue ?? summaryStats?.overdueCount} Overdue</span>
            </button>
          )}
          {projectsList.length > 0 && (
            <Select
              size="sm"
              id="approvals-project-filter"
              value={selectedProjectFilter}
              onChange={(e) => setSelectedProjectFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Projects' },
                ...projectsList.map((p) => ({
                  value: p.id || p._id,
                  label: p.name || p.title
                }))
              ]}
              style={{ width: 'auto', minWidth: '185px' }}
            />
          )}
        </div>
      </div>

      {loading ? (
        <div className="approvals-empty-wrap">
          <div className="approvals-loading-skeleton">
            <span className="btn-spinner" style={{ width: '28px', height: '28px', borderWidth: '3px' }} />
            <span>Loading studio drawing approvals from database...</span>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="approvals-empty-wrap">
          <EmptyState
            icon={emptyDetails.icon}
            title={emptyDetails.title}
            message={emptyDetails.message}
            actionButton={
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => {
                  setNewRequestForm((prev) => ({
                    ...prev,
                    type: activeTab === 'revisions' ? 'REVISION' : 'CLIENT_APPROVAL'
                  }));
                  setNewRequestModalOpen(true);
                }}
              >
                {emptyDetails.actionText}
              </Button>
            }
          />
        </div>
      ) : (
        <div className="approvals-grid">
          {filtered.map((item) => (
            <div key={item.id} className="approval-card">
              <div className="approval-card-top">
                <div className="dwg-badge-wrap">
                  <span className="dwg-number">{item.drawingNo}</span>
                  <span className="dwg-version">{item.version}</span>
                </div>
                <Badge
                  variant={
                    item.status === 'Approved & Sealed' || item.status === 'Approved'
                      ? 'success'
                      : item.status.includes('Revision')
                        ? 'danger'
                        : 'warning'
                  }
                >
                  {item.status}
                </Badge>
              </div>

              <h3 className="approval-card-title">{item.title}</h3>

              <div className="approval-meta-grid">
                <div>
                  <span className="meta-label">Project:</span>
                  <span className="meta-value">{item.project}</span>
                </div>
                <div>
                  <span className="meta-label">Client:</span>
                  <span className="meta-value">{item.client}</span>
                </div>
                <div>
                  <span className="meta-label">Submitted by:</span>
                  <span className="meta-value">{item.submittedBy || 'Studio Lead'}</span>
                </div>
                <div>
                  <span className="meta-label">Date:</span>
                  <span className="meta-value">{formatDate(item.submittedAt || item.date)}</span>
                </div>
              </div>

              <div className="approval-card-actions">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Eye}
                  onClick={() => handleOpenDetail(item)}
                >
                  Inspect
                </Button>

                {item.status !== 'Approved' && item.status !== 'Approved & Sealed' && item.status !== 'Withdrawn' && (
                  <Button
                    size="sm"
                    variant="primary"
                    icon={CheckCircle}
                    onClick={() => handleApprove(item)}
                  >
                    Approve
                  </Button>
                )}

                <Dropdown
                  align="right"
                  trigger={
                    <button
                      type="button"
                      className="approval-more-btn"
                      title="More actions"
                      aria-label="More approval actions"
                    >
                      <MoreVertical size={15} />
                    </button>
                  }
                >
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={async () => {
                      try {
                        await approvalService.downloadDrawingPdf(item);
                      } catch (err) {
                        console.warn('Download PDF notice:', err?.message);
                      }
                    }}
                  >
                    <Download size={14} className="dropdown-item-icon" />
                    <span>Download PDF</span>
                  </button>
                  {item.status !== 'Approved' && item.status !== 'Approved & Sealed' && item.status !== 'Withdrawn' && (
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => openRevisionModal(item)}
                    >
                      <MessageSquare size={14} className="dropdown-item-icon" />
                      <span>Request Revision</span>
                    </button>
                  )}
                  {item.isClientApproval && !['Approved & Sealed', 'Withdrawn'].includes(item.status) && (
                    <>
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => handleRemindClient(item)}
                      >
                        <Bell size={14} className="dropdown-item-icon" />
                        <span>Send Reminder</span>
                      </button>
                      <button
                        type="button"
                        className="dropdown-item"
                        onClick={() => handleWithdraw(item)}
                      >
                        <Ban size={14} className="dropdown-item-icon" />
                        <span>Withdraw Request</span>
                      </button>
                    </>
                  )}
                </Dropdown>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Revision Modal */}
      <Modal
        isOpen={revisionModalOpen}
        onClose={() => setRevisionModalOpen(false)}
        title={`Request Revision for ${selectedApp?.drawingNo || 'Drawing'}`}
        size="md"
      >
        <form onSubmit={handleRevisionSubmit} className="approval-modal-form">
          <p style={{ fontSize: '13px', color: '#7B6F62', margin: 0, lineHeight: 1.5 }}>
            Specify architectural markups, dimension amendments, or client change requests:
          </p>
          <div className="approval-form-group">
            <label className="approval-form-label" htmlFor="rev-notes">
              Revision Notes / Requested Changes <span className="required">*</span>
            </label>
            <textarea
              id="rev-notes"
              className="approval-form-textarea"
              placeholder="Enter detailed revision notes or requested changes..."
              value={revisionNotes}
              onChange={(e) => setRevisionNotes(e.target.value)}
              required
            />
          </div>
          <div className="approval-modal-actions">
            <Button type="button" variant="secondary" onClick={() => setRevisionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Submit Revision Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* New Approval Request Modal */}
      <Modal
        isOpen={newRequestModalOpen}
        onClose={() => setNewRequestModalOpen(false)}
        title="Submit Drawing Approval / Revision Request"
        size="md"
      >
        <form onSubmit={handleNewRequestSubmit} className="approval-modal-form">
          <Select
            label="Associated Architectural Project *"
            id="req-project"
            value={newRequestForm.projectId}
            onChange={(e) => {
              const pId = e.target.value;
              const p = projectsList.find((item) => (item.id || item._id) === pId);
              setNewRequestForm((prev) => ({
                ...prev,
                projectId: pId,
                projectName: p?.name || p?.title || '',
                clientName: p?.client?.name || p?.clientName || '',
                fileId: '',
                drawingId: '',
                versionId: ''
              }));
            }}
            placeholder={projectsList.length === 0 ? 'No active projects found' : 'Select architectural project'}
            options={projectsList.map((p) => ({
              value: p.id || p._id,
              label: `${p.name || p.title} (${p.projectCode || p.code || 'PRJ'})`
            }))}
            required
          />

          {newRequestForm.projectId && (
            <div>
              <Select
                label="Drawing / Project File *"
                id="req-file"
                value={newRequestForm.fileId}
                onChange={(e) => {
                  const fid = e.target.value;
                  const match = projectFiles.find((f) => String(f.fileId) === String(fid));
                  setNewRequestForm((prev) => ({
                    ...prev,
                    fileId: fid,
                    drawingId: match?.drawingId || '',
                    versionId: match?.versionId || '',
                    title: prev.title.trim() ? prev.title : (match?.title || ''),
                    drawingNo: prev.drawingNo.trim() ? prev.drawingNo : (match?.drawingNo || '')
                  }));
                }}
                placeholder={
                  filesLoading
                    ? 'Loading project files...'
                    : projectFiles.length === 0
                      ? 'No files uploaded in this project yet'
                      : 'Select drawing or file'
                }
                options={projectFiles.map((f) => ({
                  value: f.fileId,
                  label: f.label
                }))}
                disabled={filesLoading || projectFiles.length === 0}
                required
              />
              {!filesLoading && projectFiles.length === 0 && (
                <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#8A5A1E' }}>
                  This project has no uploaded files yet. Upload a file in <strong>Project Drive</strong> or <strong>Drawings</strong> first.
                </p>
              )}
            </div>
          )}

          {(() => {
            const selProj = projectsList.find((p) => (p.id || p._id) === newRequestForm.projectId);
            const hasLinked = Boolean(selProj?.clientId || selProj?.linkedClientId || selProj?.directoryClientId);
            if (!newRequestForm.projectId || (hasLinked && !clientLinkRequired)) return null;
            return (
              <div style={{
                padding: '10px 12px',
                borderRadius: '10px',
                background: '#FAF6EE',
                border: '1px solid #E5DFD5',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <span style={{ fontSize: '12px', color: '#7A541E', fontWeight: 600 }}>
                  This project is not linked to a Directory Client yet. Select a Client to link &amp; send approval:
                </span>
                {clientsList.length > 0 ? (
                  <Select
                    id="req-link-client"
                    value={linkClientId}
                    onChange={(e) => setLinkClientId(e.target.value)}
                    placeholder="Select Directory Client to link..."
                    options={clientsList.map((c) => ({
                      value: c.id || c._id,
                      label: `${c.name || c.companyName}${c.phone ? ` (${c.phone})` : ''}`
                    }))}
                  />
                ) : (
                  <span style={{ fontSize: '12px', color: '#6B5F53' }}>
                    No Directory Clients found. Please add a Client in <strong>Directory &rarr; Clients</strong> first.
                  </span>
                )}
              </div>
            );
          })()}

          <div className="approval-form-row-title-no">
            <div className="approval-form-group">
              <label className="approval-form-label" htmlFor="req-title">
                Drawing Sheet Title <span className="required">*</span>
              </label>
              <input
                id="req-title"
                type="text"
                className="approval-form-input"
                placeholder="Enter approval title"
                value={newRequestForm.title}
                onChange={(e) => setNewRequestForm({ ...newRequestForm, title: e.target.value })}
                required
              />
            </div>
            <div className="approval-form-group">
              <label className="approval-form-label" htmlFor="req-dwg-no">
                Drawing Number
              </label>
              <input
                id="req-dwg-no"
                type="text"
                className="approval-form-input"
                placeholder="Enter reference code"
                value={newRequestForm.drawingNo}
                onChange={(e) => setNewRequestForm({ ...newRequestForm, drawingNo: e.target.value })}
              />
            </div>
          </div>

          <div className="approval-form-row-2">
            <Select
              label="Request Category"
              id="req-type"
              value={newRequestForm.type}
              onChange={(e) => setNewRequestForm({ ...newRequestForm, type: e.target.value })}
              options={[
                { value: 'DRAWING', label: 'Drawing Sign-Off & Approval' },
                { value: 'FILE', label: 'Document / File Approval' },
                { value: 'BOARD', label: 'Mood Board Approval' },
                { value: 'LIBRARY_ITEM', label: 'Material / Library Specification' },
                { value: 'QUOTATION', label: 'Client Quotation Sign-Off' }
              ]}
            />
            <Select
              label="Sheet Revision Code"
              id="req-version"
              value={newRequestForm.version}
              onChange={(e) => setNewRequestForm({ ...newRequestForm, version: e.target.value })}
              options={[
                { value: 'R0', label: 'R0 (Initial Concept Release)' },
                { value: 'R1', label: 'R1 (Working Drawing Release)' },
                { value: 'R2', label: 'R2 (Structural Amendment)' },
                { value: 'R3', label: 'R3 (Site Execution Final)' }
              ]}
            />
          </div>

          <div className="approval-form-row-2">
            <div className="approval-form-group">
              <label className="approval-form-label" htmlFor="req-client">
                Client / Reviewer
              </label>
              <input
                id="req-client"
                type="text"
                className="approval-form-input"
                placeholder="Auto-filled from project or custom"
                value={newRequestForm.clientName}
                onChange={(e) => setNewRequestForm({ ...newRequestForm, clientName: e.target.value })}
              />
            </div>
            <div className="approval-form-group">
              <label className="approval-form-label" htmlFor="req-due-date">
                Target Review Date
              </label>
              <DatePicker
                value={newRequestForm.dueDate}
                onChange={(val) => setNewRequestForm({ ...newRequestForm, dueDate: val })}
                placeholder="Select target date"
                ariaLabel="Target Review Date"
                align="right"
                openUp
                fullWidth
              />
            </div>
          </div>

          <div className="approval-form-group">
            <label className="approval-form-label" htmlFor="req-notes">
              Submission Remarks / Specific Instructions
            </label>
            <textarea
              id="req-notes"
              className="approval-form-textarea"
              placeholder="Add notes on structural changes, MEP coordination, or client requests..."
              value={newRequestForm.notes}
              onChange={(e) => setNewRequestForm({ ...newRequestForm, notes: e.target.value })}
            />
          </div>

          <div className="approval-modal-actions">
            <Button type="button" variant="secondary" onClick={() => setNewRequestModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitLoading}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Detail, Decisions on Behalf, Staff Comments & Audit Timeline Modal */}
      <Modal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={detailApproval ? `${detailApproval.drawingNo} — ${detailApproval.title}` : 'Approval Details'}
        size="lg"
      >
        {detailApproval && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '13px', color: '#7B6F62' }}>
                Project: <strong style={{ color: '#1E1A17' }}>{detailApproval.project}</strong> • Client: <strong style={{ color: '#1E1A17' }}>{detailApproval.client}</strong>
              </div>
              <Badge variant={detailApproval.status.includes('Approved') ? 'success' : detailApproval.status.includes('Revision') || detailApproval.status === 'Rejected' ? 'danger' : 'warning'}>
                {detailApproval.status}
              </Badge>
            </div>

            {detailApproval.notes && (
              <p style={{ margin: 0, fontSize: '13px', color: '#4A443E', background: '#FAF8F5', padding: '10px 12px', borderRadius: '8px', border: '1px solid #E8E3DB' }}>
                {detailApproval.notes}
              </p>
            )}

            {detailLoading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#7B6F62' }}>Loading approval items &amp; audit timeline...</div>
            ) : (
              <>
                {detailApproval.isClientApproval && (
                  <div className="approval-detail-section">
                    <h4 style={{ margin: 0, fontSize: '13.5px', color: '#1E1A17' }}>
                      Approval Items &amp; Decisions ({(detailApproval.items?.length ? detailApproval.items : [detailApproval]).length})
                    </h4>
                    {(detailApproval.items?.length ? detailApproval.items : [detailApproval]).map((it, idx) => {
                      const itId = it._id || it.id || detailApproval.approvalId;
                      const dec = String(it.decision || it.status || detailApproval.rawStatus || 'PENDING').toUpperCase();
                      const isDecided = ['APPROVED', 'REJECTED', 'CHANGES_REQUESTED'].includes(dec);
                      return (
                        <div key={itId || idx} style={{ background: '#FFFFFF', border: '1px solid #E8E3DB', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: '13.5px', color: '#1E1A17' }}>
                              {it.title || it.drawingNo || `Item ${idx + 1}`} {it.version ? `(${it.version})` : ''}
                            </strong>
                            <Badge variant={dec === 'APPROVED' ? 'success' : dec === 'REJECTED' ? 'danger' : 'warning'}>
                              {dec.replace('_', ' ')}
                            </Badge>
                          </div>

                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                            <input
                              type="text"
                              className="approval-form-input"
                              style={{ flex: 1, minWidth: '180px', height: '34px' }}
                              placeholder="Remark / reason for client decision on behalf..."
                              value={behalfRemarks[itId] || ''}
                              onChange={(e) => setBehalfRemarks((p) => ({ ...p, [itId]: e.target.value }))}
                            />
                            <Button size="sm" variant="primary" icon={CheckCircle} onClick={() => handleDecisionOnBehalf(itId, 'APPROVED')}>
                              Approve (Behalf)
                            </Button>
                            <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => handleDecisionOnBehalf(itId, 'CHANGES_REQUESTED')}>
                              Changes
                            </Button>
                            {isDecided && (
                              <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => handleReopenItem(itId)}>
                                Reopen Item
                              </Button>
                            )}
                          </div>

                          {Array.isArray(it.comments) && it.comments.length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {it.comments.map((c, cIdx) => (
                                <div key={c._id || cIdx} style={{ fontSize: '12px', color: '#4A443E', background: '#FAF8F5', padding: '6px 8px', borderRadius: '6px' }}>
                                  <strong>{c.authorName || c.author?.name || 'Staff'}:</strong> {c.comment || c.text}
                                </div>
                              ))}
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: '6px' }}>
                            <input
                              type="text"
                              className="approval-form-input"
                              style={{ flex: 1, height: '34px' }}
                              placeholder="Add internal/client-visible staff comment..."
                              value={staffCommentInputs[itId] || ''}
                              onChange={(e) => setStaffCommentInputs((p) => ({ ...p, [itId]: e.target.value }))}
                            />
                            <Button size="sm" variant="secondary" icon={Send} disabled={!(staffCommentInputs[itId] || '').trim()} onClick={() => handleAddStaffComment(itId)}>
                              Comment
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="approval-detail-section">
                  <h4 style={{ margin: 0, fontSize: '13.5px', color: '#1E1A17', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <History size={14} /> Audit Timeline ({detailEvents.length})
                  </h4>
                  {detailEvents.length === 0 ? (
                    <p style={{ margin: 0, fontSize: '12px', color: '#7B6F62' }}>
                      Submitted on {formatDate(detailApproval.date)} by {detailApproval.submittedBy || 'Studio Lead'}.
                    </p>
                  ) : (
                    <div className="approval-timeline-list">
                      {detailEvents.map((ev, eIdx) => (
                        <div key={ev._id || eIdx} className="approval-timeline-event">
                          <div>
                            <div style={{ fontWeight: 600, color: '#1E1A17' }}>
                              {ev.action || ev.type || 'Event'} — {ev.actorName || ev.actor?.name || 'User'}
                            </div>
                            {ev.note && <div style={{ color: '#5A524A' }}>{ev.note}</div>}
                            <div style={{ fontSize: '11px', color: '#8C7F70' }}>
                              {ev.createdAt ? new Date(ev.createdAt).toLocaleString() : ''}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            <div className="approval-modal-actions">
              <Button type="button" variant="secondary" onClick={() => setDetailModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default ApprovalsPage;
