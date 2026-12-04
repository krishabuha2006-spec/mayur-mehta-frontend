import React, { useState, useEffect } from 'react';
import { Modal } from '../../common/Modal/Modal';
import { Input } from '../../common/Input/Input';
import { Select } from '../../common/Select/Select';
import { Button } from '../../common/Button/Button';
import { projectService } from '../../../services/projectService';
import { masterService } from '../../../services/masterService';
import { teamService } from '../../../services/teamService';
import { extractErrorMessage } from '../../../utils/errorHandler';
import {
  extractPhoneDigits10,
  formatPhoneE164India,
  validatePhone,
  validateEmail
} from '../../../utils/validators';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import './ProjectModal.css';

// Formatted Rupees in Words/Shorthand for budget field live preview
const formatRupeesWord = (val) => {
  if (!val) return '₹0';
  const clean = String(val).replace(/[^0-9.]/g, '');
  const num = Number(clean);
  if (isNaN(num) || num <= 0) return '₹0';
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Crores`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} Lakhs`;
  }
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

const initialFormState = {
  name: '',
  code: '',
  description: '',
  priority: 'MEDIUM',
  status: 'NOT_STARTED',
  projectCategoryId: '',
  projectTypeId: '',
  clientName: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  city: 'Ahmedabad',
  state: 'Gujarat',
  pincode: '',
  plannedStartDate: new Date().toISOString().slice(0, 10),
  plannedEndDate: '',
  budgetRupees: '',
  areaValue: '',
  areaUnit: 'SQFT',
  tags: '',
  managerId: '',
  applyDefaultStagesOnInit: false
};

export function ProjectModal({ isOpen, onClose, onSaved, projectToEdit = null }) {
  const [formData, setFormData] = useState(initialFormState);
  const [formErrors, setFormErrors] = useState({});
  const [categoryOptions, setCategoryOptions] = useState([]);
  const [typeOptions, setTypeOptions] = useState([]);
  const [usersDirectory, setUsersDirectory] = useState([]);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // 1. Fetch live lookups (categories, types, team directory)
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    Promise.allSettled([
      masterService.getItemsByType('PROJECT_CATEGORY'),
      masterService.getItemsByType('PROJECT_TYPE'),
      teamService.getDirectory()
    ]).then(([cats, types, dir]) => {
      if (!isMounted) return;

      if (cats.status === 'fulfilled' && Array.isArray(cats.value)) {
        setCategoryOptions(
          cats.value.map((c) => ({
            value: c._id || c.id || c.name,
            label: c.name || c.code
          }))
        );
      }

      if (types.status === 'fulfilled' && Array.isArray(types.value)) {
        setTypeOptions(
          types.value.map((t) => ({
            value: t._id || t.id || t.name,
            label: t.name || t.code
          }))
        );
      }

      if (dir.status === 'fulfilled' && Array.isArray(dir.value)) {
        setUsersDirectory(
          dir.value.map((u) => ({
            value: u._id || u.id,
            label: u.name,
            sublabel: u.designation || u.role || 'Studio Member'
          }))
        );
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // 2. Pre-fill if editing or reset if new
  useEffect(() => {
    if (!isOpen) return;
    if (projectToEdit) {
      const rawDesc = String(projectToEdit.description || '');
      const contactMatch = rawDesc.match(/(?:^|\|\s*)Contact:\s*([^|]+)/i);
      const parsedContact = projectToEdit.client?.contactPerson || projectToEdit.contactPerson || contactMatch?.[1]?.trim() || '';
      const cleanDesc = rawDesc
        .split('|')
        .map((s) => s.trim())
        .filter((s) => s && !/^Contact:\s*/i.test(s))
        .join(' | ');
      const mgrFromMembers = Array.isArray(projectToEdit.members)
        ? projectToEdit.members.find((m) => m.role === 'MANAGER')
        : null;
      const resolvedManagerId =
        projectToEdit.managerId ||
        projectToEdit.manager?._id ||
        projectToEdit.manager?.id ||
        mgrFromMembers?.userId ||
        mgrFromMembers?._id ||
        '';
      const rawUnit = String(projectToEdit.area?.unit || projectToEdit.areaUnit || 'SQFT').toUpperCase();
      const normalizedUnit = rawUnit.includes('M') ? 'SQM' : 'SQFT';

      setFormData({
        name: projectToEdit.name || '',
        code: projectToEdit.code || projectToEdit.projectCode || '',
        description: cleanDesc,
        priority: projectToEdit.priority || 'MEDIUM',
        status: projectToEdit.status || 'NOT_STARTED',
        projectCategoryId: projectToEdit.projectCategoryId || '',
        projectTypeId: projectToEdit.projectTypeId || '',
        clientName: projectToEdit.client?.name || projectToEdit.clientName || '',
        contactPerson: parsedContact,
        email: projectToEdit.client?.email || projectToEdit.email || '',
        phone: extractPhoneDigits10(projectToEdit.client?.phone || projectToEdit.phone || ''),
        address: projectToEdit.site?.line1 || projectToEdit.site?.address || projectToEdit.address || '',
        city: projectToEdit.site?.city || projectToEdit.city || 'Ahmedabad',
        state: projectToEdit.site?.state || projectToEdit.state || 'Gujarat',
        pincode: projectToEdit.site?.pincode || projectToEdit.pincode || '',
        plannedStartDate: (projectToEdit.plannedStartDate || projectToEdit.startDate)
          ? (projectToEdit.plannedStartDate || projectToEdit.startDate).slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        plannedEndDate: (projectToEdit.plannedEndDate || projectToEdit.expectedEndDate || projectToEdit.targetEndDate)
          ? (projectToEdit.plannedEndDate || projectToEdit.expectedEndDate || projectToEdit.targetEndDate).slice(0, 10)
          : '',
        budgetRupees: projectToEdit.budgetPaise ? String(projectToEdit.budgetPaise / 100) : (projectToEdit.budgetRupees || ''),
        areaValue: (projectToEdit.area?.value ?? projectToEdit.area?.builtUp)
          ? String(projectToEdit.area?.value ?? projectToEdit.area?.builtUp)
          : (projectToEdit.areaValue || ''),
        areaUnit: normalizedUnit,
        tags: Array.isArray(projectToEdit.tags) ? projectToEdit.tags.join(', ') : '',
        managerId: resolvedManagerId,
        applyDefaultStagesOnInit: false
      });
    } else {
      setFormData(initialFormState);
    }
    setFormErrors({});
    setServerError('');
    setSuccessMsg('');
  }, [isOpen, projectToEdit]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Field validations
    const errors = {};
    if (!formData.name?.trim()) {
      errors.name = 'Project Name is required';
    } else if (formData.name.trim().length < 2) {
      errors.name = 'Project Name must be at least 2 characters';
    }
    if (!formData.clientName?.trim()) {
      errors.clientName = 'Client Organization / Name is required';
    } else if (formData.clientName.trim().length < 2) {
      errors.clientName = 'Client Name must be at least 2 characters';
    }
    const phoneErr = validatePhone(formData.phone, { label: 'Client phone number' });
    if (phoneErr) errors.phone = phoneErr;

    const emailErr = validateEmail(formData.email, { label: 'Client email' });
    if (emailErr) errors.email = emailErr;

    if (formData.budgetRupees) {
      const budgetClean = Number(String(formData.budgetRupees).replace(/[^0-9.-]/g, ''));
      if (isNaN(budgetClean) || budgetClean < 0) {
        errors.budgetRupees = 'Budget must be a positive number';
      }
    }
    if (formData.areaValue) {
      const areaClean = Number(formData.areaValue);
      if (isNaN(areaClean) || areaClean < 0) {
        errors.areaValue = 'Built-up area cannot be negative';
      }
    }
    if (formData.plannedStartDate && formData.plannedEndDate) {
      if (new Date(formData.plannedEndDate) < new Date(formData.plannedStartDate)) {
        errors.plannedEndDate = 'Handover date cannot be earlier than start date';
      }
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setSaving(true);
    setServerError('');
    setSuccessMsg('');

    // Payload builder conforming directly to backend Zod schema
    const payload = {
      name: formData.name.trim(),
      priority: formData.priority || 'MEDIUM',
      client: {
        name: formData.clientName.trim()
      },
      site: {
        city: formData.city?.trim() || 'Ahmedabad'
      },
      startDate: formData.plannedStartDate
        ? new Date(formData.plannedStartDate).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10)
    };

    if (formData.phone?.trim()) {
      const formatted = formatPhoneE164India(formData.phone);
      if (formatted) payload.client.phone = formatted;
    }
    if (formData.email?.trim()) {
      payload.client.email = formData.email.trim().toLowerCase();
    }
    if (formData.address?.trim()) {
      payload.site.line1 = formData.address.trim();
    }
    if (formData.state?.trim()) {
      payload.site.state = formData.state.trim();
    }
    if (formData.pincode?.trim()) {
      payload.site.pincode = formData.pincode.trim();
    }

    if (formData.plannedEndDate) {
      payload.expectedEndDate = new Date(formData.plannedEndDate).toISOString().slice(0, 10);
    }

    // Description & Contact person (avoid overwriting or duplicating Contact suffix on edits)
    const rawDesc = formData.description?.trim() || '';
    const descParts = [];
    if (rawDesc) {
      descParts.push(rawDesc);
    }
    const contactStr = formData.contactPerson?.trim();
    if (contactStr && !rawDesc.toLowerCase().includes(`contact: ${contactStr.toLowerCase()}`)) {
      descParts.push(`Contact: ${contactStr}`);
    }
    if (descParts.length > 0) {
      payload.description = descParts.join(' | ').slice(0, 2000);
    }

    // Budget in Paise (Integer)
    if (formData.budgetRupees) {
      const budgetClean = Number(String(formData.budgetRupees).replace(/[^0-9.]/g, ''));
      if (!isNaN(budgetClean) && budgetClean > 0) {
        payload.budgetPaise = Math.round(budgetClean * 100);
      }
    }

    // Built-up Area matching backend schema (area.value and area.unit)
    if (formData.areaValue) {
      const areaClean = Number(formData.areaValue);
      if (!isNaN(areaClean) && areaClean > 0) {
        const rawUnit = (formData.areaUnit || 'SQFT').toUpperCase();
        const cleanUnit = rawUnit.includes('M') ? 'SQM' : 'SQFT';
        payload.area = {
          value: areaClean,
          unit: cleanUnit
        };
      }
    }

    // Category & Typology (Only send if valid 24-character hex ObjectId)
    const isObjectId = (val) => typeof val === 'string' && /^[0-9a-fA-F]{24}$/.test(val.trim());
    if (isObjectId(formData.projectCategoryId)) {
      payload.projectCategoryId = formData.projectCategoryId.trim();
    }
    if (isObjectId(formData.projectTypeId)) {
      payload.projectTypeId = formData.projectTypeId.trim();
    }

    // Project Manager membership assignment
    if (isObjectId(formData.managerId)) {
      payload.members = [{ userId: formData.managerId.trim(), role: 'MANAGER' }];
    }

    // Tags
    if (formData.tags) {
      const tagList = formData.tags.split(',').map((t) => t.trim().slice(0, 30)).filter(Boolean);
      if (tagList.length > 0) {
        payload.tags = tagList.slice(0, 20);
      }
    }

    if (formData.applyDefaultStagesOnInit === true) {
      payload.applyDefaultStages = true;
    }

    try {
      let result;
      if (projectToEdit) {
        const projId = projectToEdit._id || projectToEdit.id;
        result = await projectService.updateProject(projId, {
          ...payload,
          expectedVersion: projectToEdit.version
        });

        // Apply Manager assignment change on Edit if changed
        const prevMgr = projectToEdit.managerId ||
          projectToEdit.manager?._id ||
          projectToEdit.manager?.id ||
          (Array.isArray(projectToEdit.members) ? projectToEdit.members.find((m) => m.role === 'MANAGER')?.userId : '') ||
          '';
        if (formData.managerId && isObjectId(formData.managerId) && formData.managerId.trim() !== String(prevMgr)) {
          await projectService.addProjectMember(projId, {
            userId: formData.managerId.trim(),
            role: 'MANAGER'
          }).catch((mErr) => {
            if (mErr?.response?.status !== 409) {
              console.warn('Edit manager update note:', mErr?.message);
            }
          });
        }

        // Apply Status transition on Edit if status changed
        if (formData.status && formData.status !== projectToEdit.status) {
          await projectService.updateProjectStatus(projId, {
            status: formData.status,
            ...(formData.status === 'ON_HOLD' || formData.status === 'CANCELLED'
              ? { reason: 'Updated from Edit Project modal' }
              : {}),
            ...(formData.status === 'COMPLETED' ? { confirmOpenStages: true } : {})
          });
        }

        setSuccessMsg(`Project "${result?.name || 'Record'}" updated successfully!`);
      } else {
        result = await projectService.createProject(payload);
        const codeDisplay = result?.projectCode || result?.code || result?.name || 'New Project';
        setSuccessMsg(`Project "${codeDisplay}" registered successfully!`);

        // Assign Project Manager if selected (avoid 409 if creator/manager is already in result.members)
        if (formData.managerId && isObjectId(formData.managerId) && (result?._id || result?.id)) {
          const projId = result._id || result.id;
          const mgrId = formData.managerId.trim();
          const existingMember = Array.isArray(result.members)
            ? result.members.find((m) => String(m.userId || m.user?._id || m.user?.id || m._id || m.id) === mgrId)
            : null;
          try {
            if (existingMember) {
              if (existingMember.role !== 'MANAGER') {
                await projectService.updateProjectMember(projId, mgrId, { role: 'MANAGER' });
              }
            } else {
              await projectService.addProjectMember(projId, {
                userId: mgrId,
                role: 'MANAGER'
              });
            }
          } catch (mErr) {
            if (mErr?.response?.status !== 409) {
              console.warn('Manager assignment note:', mErr?.message);
            }
          }
        }

        // Transition status if non-default
        if (formData.status && formData.status !== 'NOT_STARTED' && (result?._id || result?.id)) {
          try {
            await projectService.updateProjectStatus(result._id || result.id, {
              status: formData.status,
              reason: 'Initial status selected during project registration'
            });
          } catch {}
        }
      }

      window.dispatchEvent(new CustomEvent('mm:entity-created', { detail: { type: 'project' } }));

      if (onSaved) {
        onSaved(result);
      }

      setTimeout(() => {
        onClose();
      }, 700);
    } catch (err) {
      setServerError(extractErrorMessage(err) || 'Failed to save project');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={projectToEdit ? `Edit Project: ${projectToEdit.name}` : 'Register New Architectural Project'}
      maxWidth="680px"
    >
      <form onSubmit={handleSubmit} noValidate className="project-modal-form">
        {serverError && (
          <div className="project-modal-alert danger">
            <AlertCircle size={16} />
            <span>{serverError}</span>
          </div>
        )}
        {successMsg && (
          <div className="project-modal-alert success">
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="form-grid-2">
          <Input
            label="Project Name *"
            id="modal-proj-name"
            placeholder="Enter project name"
            value={formData.name}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, name: e.target.value }));
              if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: '' }));
            }}
            error={formErrors.name}
            required
          />
          <Select
            label="Priority"
            id="modal-proj-priority"
            value={formData.priority || 'MEDIUM'}
            onChange={(e) => setFormData((prev) => ({ ...prev, priority: e.target.value }))}
            options={[
              { value: 'LOW', label: 'Low' },
              { value: 'MEDIUM', label: 'Medium' },
              { value: 'HIGH', label: 'High' },
              { value: 'URGENT', label: 'Urgent' }
            ]}
          />
        </div>

        <div className="form-grid-2">
          <Input
            label="Client Organization / Name *"
            id="modal-proj-client"
            placeholder="Enter client name"
            value={formData.clientName}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, clientName: e.target.value }));
              if (formErrors.clientName) setFormErrors((prev) => ({ ...prev, clientName: '' }));
            }}
            error={formErrors.clientName}
            required
          />
          <Input
            label="Contact Person"
            id="modal-proj-contact"
            placeholder="Enter contact person"
            value={formData.contactPerson}
            onChange={(e) => setFormData((prev) => ({ ...prev, contactPerson: e.target.value }))}
          />
        </div>

        <div className="form-grid-2">
          <Input
            label="Client Phone Number"
            id="modal-proj-phone"
            type="tel"
            isPhone={true}
            placeholder="10-digit mobile number"
            value={formData.phone}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, phone: e.target.value }));
              if (formErrors.phone) setFormErrors((prev) => ({ ...prev, phone: '' }));
            }}
            error={formErrors.phone}
          />
          <Input
            label="Client Email Address"
            id="modal-proj-email"
            type="email"
            placeholder="Enter client email address"
            value={formData.email}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, email: e.target.value }));
              if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: '' }));
            }}
            error={formErrors.email}
          />
        </div>

        <div className="form-grid-2">
          <Select
            label="Project Category"
            id="modal-proj-cat"
            value={formData.projectCategoryId}
            onChange={(e) => setFormData((prev) => ({ ...prev, projectCategoryId: e.target.value }))}
            placeholder="Select project category..."
            options={categoryOptions}
          />
          <Select
            label="Typology / Type"
            id="modal-proj-type"
            value={formData.projectTypeId}
            onChange={(e) => setFormData((prev) => ({ ...prev, projectTypeId: e.target.value }))}
            placeholder="Select project typology..."
            options={typeOptions}
          />
        </div>

        <div className="form-grid-2">
          <Input
            label="City / Location"
            id="modal-proj-city"
            placeholder="Enter city"
            value={formData.city}
            onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
          />
          <Input
            label="Site Address"
            id="modal-proj-address"
            placeholder="Enter site address"
            value={formData.address}
            onChange={(e) => setFormData((prev) => ({ ...prev, address: e.target.value }))}
          />
        </div>

        <div className="form-grid-2">
          <Input
            label="State"
            id="modal-proj-state"
            placeholder="Enter state"
            value={formData.state}
            onChange={(e) => setFormData((prev) => ({ ...prev, state: e.target.value }))}
          />
          <Input
            label="Pincode"
            id="modal-proj-pincode"
            placeholder="Enter pincode"
            value={formData.pincode}
            onChange={(e) => setFormData((prev) => ({ ...prev, pincode: e.target.value.replace(/[^0-9]/g, '').slice(0, 6) }))}
          />
        </div>

        <div className="form-grid-2">
          <div className="budget-field-container">
            <Input
              label="Estimated Budget (₹)"
              id="modal-proj-budget"
              type="text"
              inputMode="numeric"
              placeholder="Enter estimated budget"
              value={formData.budgetRupees}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, budgetRupees: e.target.value.replace(/[^0-9.]/g, '') }));
                if (formErrors.budgetRupees) setFormErrors((prev) => ({ ...prev, budgetRupees: '' }));
              }}
              error={formErrors.budgetRupees}
            />
            {formData.budgetRupees && (
              <div className="budget-live-preview">
                <span className="budget-preview-label">Live In Words:</span>{' '}
                <span className="budget-preview-val">{formatRupeesWord(formData.budgetRupees)}</span>
              </div>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '10px' }}>
            <Input
              label="Built-up Area"
              id="modal-proj-area"
              type="number"
              min="0"
              placeholder="Enter area"
              value={formData.areaValue}
              onChange={(e) => {
                setFormData((prev) => ({ ...prev, areaValue: e.target.value }));
                if (formErrors.areaValue) setFormErrors((prev) => ({ ...prev, areaValue: '' }));
              }}
              error={formErrors.areaValue}
            />
            <Select
              label="Unit"
              id="modal-proj-area-unit"
              value={formData.areaUnit || 'SQFT'}
              onChange={(e) => setFormData((prev) => ({ ...prev, areaUnit: e.target.value }))}
              options={[
                { value: 'SQFT', label: 'Sq. Ft.' },
                { value: 'SQM', label: 'Sq. M.' }
              ]}
            />
          </div>
        </div>

        <div className="form-grid-2">
          <Select
            label="Project Manager"
            id="modal-proj-manager"
            value={formData.managerId}
            onChange={(e) => setFormData((prev) => ({ ...prev, managerId: e.target.value }))}
            placeholder="Select Project Manager..."
            options={usersDirectory}
          />
          <Select
            label="Status"
            id="modal-proj-status"
            value={formData.status || 'NOT_STARTED'}
            onChange={(e) => setFormData((prev) => ({ ...prev, status: e.target.value }))}
            options={[
              { value: 'NOT_STARTED', label: 'Not Started' },
              { value: 'IN_PROGRESS', label: 'In Progress' },
              { value: 'ON_HOLD', label: 'On Hold' },
              ...(projectToEdit ? [
                { value: 'COMPLETED', label: 'Completed' },
                { value: 'CANCELLED', label: 'Cancelled' }
              ] : [])
            ]}
          />
        </div>

        <div className="form-grid-2">
          <Input
            label="Planned Start Date"
            id="modal-proj-start"
            type="date"
            value={formData.plannedStartDate}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, plannedStartDate: e.target.value }));
              if (formErrors.plannedEndDate) setFormErrors((prev) => ({ ...prev, plannedEndDate: '' }));
            }}
          />
          <Input
            label="Target Handover Date"
            id="modal-proj-handover"
            type="date"
            value={formData.plannedEndDate}
            onChange={(e) => {
              setFormData((prev) => ({ ...prev, plannedEndDate: e.target.value }));
              if (formErrors.plannedEndDate) setFormErrors((prev) => ({ ...prev, plannedEndDate: '' }));
            }}
            error={formErrors.plannedEndDate}
          />
        </div>

        <div className="form-grid-1">
          <Input
            label="Project Tags"
            id="modal-proj-tags"
            placeholder="Enter tags (comma separated)"
            value={formData.tags}
            onChange={(e) => setFormData((prev) => ({ ...prev, tags: e.target.value }))}
          />
        </div>

        <div className="form-grid-1">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label className="form-label" htmlFor="modal-proj-desc">
              Project Scope / Notes (Optional)
            </label>
            <textarea
              id="modal-proj-desc"
              className="form-input"
              style={{ height: '70px', padding: '10px 14px', resize: 'vertical' }}
              placeholder="Brief architectural scope, spatial concept, or client requirements..."
              value={formData.description}
              onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
            />
          </div>
        </div>

        {!projectToEdit && (
          <div className="form-grid-1">
            <label className="project-checkbox-label">
              <input
                type="checkbox"
                checked={formData.applyDefaultStagesOnInit}
                onChange={(e) => setFormData((prev) => ({ ...prev, applyDefaultStagesOnInit: e.target.checked }))}
              />
              <span>
                <strong>Auto-generate standard architectural drawing stages</strong> (Concept, Schematic, Design Development, Working Drawings, GFC)
              </span>
            </label>
          </div>
        )}

        <div className="form-actions-row">
          <Button
            variant="secondary"
            type="button"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            loading={saving}
          >
            {projectToEdit ? 'Save Changes' : 'Create Project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export default ProjectModal;

