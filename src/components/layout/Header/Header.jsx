import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Mail,
  MessageSquare,
  Bell,
  Menu,
  LogOut,
  Settings,
  CreditCard,
  Shield,
  Building2,
  KeyRound,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  User,
  Search,
  CheckSquare,
  FolderPlus,
  ClipboardList,
  UserPlus,
  Building,
  UploadCloud,
  MonitorOff,
  X
} from 'lucide-react';
import { useAuth } from '../../../hooks/useAuth';
import { useConfirm } from '../../../context/ConfirmationContext';
import { IconButton } from '../../common/IconButton/IconButton';
import { Avatar } from '../../common/Avatar/Avatar';
import { Dropdown } from '../../common/Dropdown/Dropdown';
import { MayurMehtaLogo, MayurMehtaSymbol } from '../../common/MayurMehtaLogo/MayurMehtaLogo';
import { TaskModal } from '../../tasks/TaskModal/TaskModal';
import { ProjectModal } from '../../projects/ProjectModal/ProjectModal';
import { NotificationDropdown } from '../../common/NotificationDropdown/NotificationDropdown';
import { ChatDropdown } from '../../common/ChatDropdown/ChatDropdown';
import { MailDropdown } from '../../common/MailDropdown/MailDropdown';
import { UniversalSearchBar } from './UniversalSearchBar';
import { Modal } from '../../common/Modal/Modal';
import { Input } from '../../common/Input/Input';
import { Button } from '../../common/Button/Button';
import { authService } from '../../../services/authService';
import { teamService } from '../../../services/teamService';
import { companyService } from '../../../services/companyService';
import { extractErrorMessage } from '../../../utils/errorHandler';
import { MESSAGES } from '../../../constants/messages';
import { ROUTES } from '../../../constants/routes';
import { ROLES } from '../../../constants/enums';
import './Header.css';

export function Header({ onOpenMobileMenu, onToggleSidebar, sidebarExpanded }) {
  const { user, company, headerBadges, logout, logoutAll, refreshUser } = useAuth();
  const confirm = useConfirm();
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [quickProjectOpen, setQuickProjectOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changeLoading, setChangeLoading] = useState(false);
  const [changeError, setChangeError] = useState('');
  const [changeSuccess, setChangeSuccess] = useState('');

  // My Profile State (M1.4 PATCH /team/me)
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ name: '', mobile: '', designation: '' });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [isScrolled, setIsScrolled] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled((window.scrollY || window.pageYOffset || 0) > 8);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleOpenProfile = () => {
    setProfileForm({
      name: user?.name || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || '',
      mobile: user?.mobile || '',
      designation: user?.designation || user?.role || ''
    });
    setProfileError('');
    setProfileSuccess('');
    setProfileModalOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!profileForm.name.trim()) {
      setProfileError('Name is required');
      return;
    }

    let formattedMobile = undefined;
    if (profileForm.mobile?.trim()) {
      const cleanMobile = profileForm.mobile.trim().replace(/\D/g, '');
      if (cleanMobile.length !== 10) {
        setProfileError('Mobile number must be exactly 10 digits');
        return;
      }
      formattedMobile = `+91${cleanMobile}`;
    }

    setProfileLoading(true);
    setProfileError('');
    try {
      await teamService.updateSelf({
        name: profileForm.name.trim(),
        mobile: formattedMobile,
        designation: profileForm.designation?.trim() || undefined
      });
      if (refreshUser) {
        await refreshUser();
      }
      setProfileSuccess('Profile details saved successfully.');
      setTimeout(() => {
        setProfileModalOpen(false);
      }, 900);
    } catch (err) {
      setProfileError(extractErrorMessage(err, 'Failed to update profile'));
    } finally {
      setProfileLoading(false);
    }
  };

  const userLetter = user?.avatarLetter || user?.firstName?.[0] || 'M';
  const hasCustomLogo = company?.branding?.hasLogo || company?.logo?.hasLogo;
  const [companyLogoUrl, setCompanyLogoUrl] = useState(null);

  useEffect(() => {
    let active = true;
    let objectUrl = null;
    if (!hasCustomLogo) {
      setCompanyLogoUrl(null);
      return;
    }
    companyService.getLogoBlob()
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setCompanyLogoUrl(objectUrl);
      })
      .catch(() => {
        if (active) setCompanyLogoUrl(null);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [hasCustomLogo]);

  // Auto-open modal if backend flagged that password change is required
  useEffect(() => {
    if (user?.mustChangePassword) {
      setChangePasswordOpen(true);
    }
  }, [user?.mustChangePassword]);

  const handleLogout = () => {
    logout();
    navigate(ROUTES.LOGIN);
  };

  const handleLogoutAll = async () => {
    const ok = await confirm({
      title: 'Log Out From All Devices?',
      message: 'This will immediately revoke your active sessions across all browsers, tablets, and mobile devices. You will need to sign in again.',
      confirmText: 'Log Out All Devices',
      cancelText: 'Cancel',
      variant: 'danger'
    });
    if (!ok) return;
    await logoutAll();
    navigate(ROUTES.LOGIN, {
      state: { message: 'Signed out from all devices successfully.' }
    });
  };

  const handleChangePasswordSubmit = async (e) => {
    e.preventDefault();
    setChangeError('');
    setChangeSuccess('');

    if (!currentPassword) {
      setChangeError('Please enter your current password');
      return;
    }
    if (newPassword.length < 8) {
      setChangeError('New password must be at least 8 characters long');
      return;
    }
    if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setChangeError('New password must contain both letters and numbers');
      return;
    }
    if (newPassword !== confirmPassword) {
      setChangeError('New passwords do not match');
      return;
    }

    setChangeLoading(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      setChangeSuccess('Password updated successfully! Redirecting to login...');
      setTimeout(() => {
        logout();
        navigate(ROUTES.LOGIN, { state: { message: 'Password changed successfully. Please log in with your new password.' } });
      }, 1500);
    } catch (err) {
      setChangeError(extractErrorMessage(err, 'Failed to update password'));
    } finally {
      setChangeLoading(false);
    }
  };

  return (
    <>
      <header className={`app-header ${sidebarExpanded ? 'sidebar-is-expanded' : 'sidebar-is-collapsed'} ${isScrolled ? 'is-scrolled' : ''}`}>
        {/* Left: Mobile hamburger trigger + Mayur Mehta Brand Logo */}
        <div className="header-left">
          <button
            type="button"
            className="header-mobile-toggle"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
          >
            <Menu size={22} />
          </button>

          <div
            className="header-company-brand"
            onClick={() => {
              if (onToggleSidebar) onToggleSidebar();
              else navigate(ROUTES.DASHBOARD);
            }}
            role="button"
            tabIndex={0}
            title={sidebarExpanded ? 'Click logo to collapse sidebar (icons only)' : 'Click logo to expand sidebar (icons + names)'}
            style={{ cursor: 'pointer' }}
          >
            {hasCustomLogo && companyLogoUrl ? (
              <div className="header-brand-lockup">
                <img
                  src={companyLogoUrl}
                  alt={company?.name || 'Company Logo'}
                  className="header-brand-custom-img"
                  onError={() => setCompanyLogoUrl(null)}
                />
                {company?.name && (
                  <span className="header-brand-name header-company-title-text">
                    {company.name}
                  </span>
                )}
              </div>
            ) : company?.name ? (
              <>
                <div className="header-logo-full header-brand-lockup">
                  <span className="header-brand-mark">
                    <MayurMehtaSymbol size={24} color="charcoal" strokeWidth={2.6} />
                  </span>
                  <span className="header-brand-name">{company.name}</span>
                </div>
                <div className="header-logo-symbol">
                  <MayurMehtaSymbol size={32} color="charcoal" strokeWidth={2.8} />
                </div>
              </>
            ) : (
              <>
                <div className="header-logo-full">
                  <MayurMehtaLogo size="sm" showTagline={true} color="charcoal" />
                </div>
                <div className="header-logo-symbol">
                  <MayurMehtaSymbol size={34} color="charcoal" strokeWidth={2.8} />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Center: Universal Studio Search Bar with Direct Typing & Live Dropdown */}
        <UniversalSearchBar />

        {/* Right: Quick-add, Mail, Chat, Bell, Avatar */}
        <div className="header-right">
          {/* Quick Create Dropdown Menu */}
          <Dropdown
            align="right"
            menuClassName="quick-create-dropdown-menu"
            trigger={
              <IconButton
                icon={Plus}
                variant="primary"
                title="Create new task, project, member or contact"
                ariaLabel="Quick add"
              />
            }
          >
            <div className="quick-create-menu-header">
              <span className="quick-create-menu-title">Create New</span>
            </div>
            <div className="quick-create-menu-list">
              <button
                type="button"
                className="dropdown-item quick-create-item"
                onClick={() => setQuickTaskOpen(true)}
              >
                <span className="quick-create-item-icon">
                  <CheckSquare size={15} />
                </span>
                <span className="quick-create-item-content">
                  <span className="quick-create-item-label">New Task</span>
                  <span className="quick-create-item-sub">Assign &amp; track studio work</span>
                </span>
              </button>
              <button
                type="button"
                className="dropdown-item quick-create-item"
                onClick={() => setQuickProjectOpen(true)}
              >
                <span className="quick-create-item-icon">
                  <FolderPlus size={15} />
                </span>
                <span className="quick-create-item-content">
                  <span className="quick-create-item-label">New Project</span>
                  <span className="quick-create-item-sub">Start a new architecture job</span>
                </span>
              </button>
              <button
                type="button"
                className="dropdown-item quick-create-item"
                onClick={() => navigate(`${ROUTES.TEAM}?action=invite`)}
              >
                <span className="quick-create-item-icon">
                  <UserPlus size={15} />
                </span>
                <span className="quick-create-item-content">
                  <span className="quick-create-item-label">Invite Member</span>
                  <span className="quick-create-item-sub">Add teammate to workspace</span>
                </span>
              </button>
              <button
                type="button"
                className="dropdown-item quick-create-item"
                onClick={() => navigate(`${ROUTES.DIRECTORY}?tab=partners&action=create`)}
              >
                <span className="quick-create-item-icon">
                  <Building size={15} />
                </span>
                <span className="quick-create-item-content">
                  <span className="quick-create-item-label">Directory Contact</span>
                  <span className="quick-create-item-sub">Add partner, vendor or client</span>
                </span>
              </button>
            </div>
          </Dropdown>

          {/* Mail Dropdown with Live Dispatches & Outbox */}
          <div className="header-desktop-icon">
            <MailDropdown />
          </div>

          {/* Chat Dropdown with Live Task & Project Threads */}
          <div className="header-desktop-icon">
            <ChatDropdown />
          </div>

          {/* Bell Notification Dropdown with Live Swagger API Integration */}
          <NotificationDropdown />

          {/* User Avatar with Profile Dropdown */}
          <Dropdown
            align="right"
            trigger={
              <div className="header-avatar-trigger" title={`${user?.firstName || 'Mayur'} (${user?.role || 'Owner'})`}>
                <Avatar
                  src={user?.avatarUrl}
                  letter={userLetter}
                  size="md"
                  alt={user?.firstName || 'Mayur'}
                />
              </div>
            }
          >
            {/* Elegant User Profile Header */}
            <div className="header-user-menu-header">
              <Avatar
                src={user?.avatarUrl}
                letter={userLetter}
                size="md"
                alt={user?.firstName || 'Mayur'}
              />
              <div className="header-user-menu-details">
                <span className="user-name">{user?.firstName} {user?.lastName || ''}</span>
                <span className="user-email">{user?.email}</span>
                <span className="user-role-badge">{user?.role}</span>
              </div>
            </div>

            <div className="header-menu-divider" />

            <button
              type="button"
              className="dropdown-item header-mobile-only-item"
              onClick={() => navigate(ROUTES.CHAT)}
            >
              <MessageSquare size={16} className="dropdown-item-icon" />
              <span>Team Chat</span>
            </button>

            <button
              type="button"
              className="dropdown-item"
              onClick={handleOpenProfile}
            >
              <User size={16} className="dropdown-item-icon" />
              <span>My Profile</span>
            </button>

            <button
              type="button"
              className="dropdown-item"
              onClick={() => navigate(ROUTES.SETTINGS)}
            >
              <Settings size={16} className="dropdown-item-icon" />
              <span>Settings</span>
            </button>

            {(user?.role === ROLES.OWNER || user?.role === ROLES.ADMIN) && (
              <button
                type="button"
                className="dropdown-item"
                onClick={() => navigate(ROUTES.BILLING)}
              >
                <CreditCard size={16} className="dropdown-item-icon" />
                <span>{MESSAGES.BILLING.TITLE}</span>
              </button>
            )}

            {user?.role === ROLES.SUPER_ADMIN && (
              <button
                type="button"
                className="dropdown-item"
                onClick={() => navigate(ROUTES.ADMIN)}
              >
                <Shield size={16} className="dropdown-item-icon" />
                <span>Super Admin Panel</span>
              </button>
            )}

            <button
              type="button"
              className="dropdown-item"
              onClick={() => {
                setChangeError('');
                setChangeSuccess('');
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
                setChangePasswordOpen(true);
              }}
            >
              <KeyRound size={16} className="dropdown-item-icon" />
              <span>Change Password</span>
            </button>

            <div className="header-menu-divider" />

            <button
              type="button"
              className="dropdown-item dropdown-item-warning"
              onClick={handleLogoutAll}
            >
              <MonitorOff size={16} className="dropdown-item-icon" />
              <span>Logout All Devices</span>
            </button>

            <button
              type="button"
              className="dropdown-item dropdown-item-danger"
              onClick={handleLogout}
            >
              <LogOut size={16} className="dropdown-item-icon" />
              <span>{MESSAGES.AUTH.LOGOUT_BUTTON}</span>
            </button>
          </Dropdown>
        </div>
      </header>

      {/* Real Task Modal - Opens in the Middle (Same as TasksPage) */}
      <TaskModal
        isOpen={quickTaskOpen}
        onClose={() => setQuickTaskOpen(false)}
        onSaved={() => {
          window.dispatchEvent(new CustomEvent('mm:entity-created', { detail: { type: 'task' } }));
        }}
      />

      {/* Real Project Modal (Module M1.7) */}
      <ProjectModal
        isOpen={quickProjectOpen}
        onClose={() => setQuickProjectOpen(false)}
        onSaved={() => {
          window.dispatchEvent(new CustomEvent('mm:entity-created', { detail: { type: 'project' } }));
        }}
      />

      {/* Change Password Modal (Module M1.2 Section 4.1.9) */}
      <Modal
        isOpen={changePasswordOpen}
        onClose={() => {
          if (!user?.mustChangePassword) setChangePasswordOpen(false);
        }}
        title="Change Account Password"
      >
        <form onSubmit={handleChangePasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {user?.mustChangePassword && (
            <div style={{ padding: '10px 14px', background: '#FEF3C7', color: '#92400E', borderRadius: '8px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} />
              <span>Password change is required before continuing in your workspace.</span>
            </div>
          )}

          {changeSuccess && (
            <div style={{ padding: '10px 14px', background: '#D1FAE5', color: '#065F46', borderRadius: '8px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} />
              <span>{changeSuccess}</span>
            </div>
          )}

          {changeError && (
            <div style={{ padding: '10px 14px', background: '#FEE2E2', color: '#991B1B', borderRadius: '8px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertCircle size={16} />
              <span>{changeError}</span>
            </div>
          )}

          <Input
            label="Current Password *"
            type="password"
            id="current-password"
            placeholder="Enter your current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />

          <div style={{ position: 'relative' }}>
            <Input
              label="New Password *"
              type={showPassword ? 'text' : 'password'}
              id="new-password"
              placeholder="Minimum 8 characters (letters & numbers)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              style={{ position: 'absolute', right: '12px', top: '35px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-tertiary)' }}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          <Input
            label="Confirm New Password *"
            type="password"
            id="confirm-password"
            placeholder="Re-enter your new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />

          <div className="form-actions-row">
            {!user?.mustChangePassword && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setChangePasswordOpen(false)}
                disabled={changeLoading}
              >
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              variant="primary"
              disabled={changeLoading}
            >
              {changeLoading ? 'Updating...' : 'Update Password'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: My Profile (Module M1.4 PATCH /team/me) */}
      <Modal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
        title="My Profile & Identity"
      >
        <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {profileError && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#b91c1c', fontSize: '13px' }}>
              <AlertCircle size={16} />
              <span>{profileError}</span>
            </div>
          )}

          {profileSuccess && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', color: '#047857', fontSize: '13px' }}>
              <CheckCircle2 size={16} />
              <span>{profileSuccess}</span>
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '12px', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
            <Avatar letter={userLetter} size="md" />
            <div>
              <p style={{ fontWeight: 600, fontSize: '14px', margin: 0, color: 'var(--color-text)' }}>
                {user?.email}
              </p>
              <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-primary)', background: 'rgba(123, 111, 98, 0.1)', padding: '2px 8px', borderRadius: '4px', textTransform: 'uppercase' }}>
                {user?.role || 'MEMBER'}
              </span>
            </div>
          </div>

          <Input
            label="Full Name *"
            id="profile-name"
            value={profileForm.name}
            onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
            placeholder="Enter full name"
            required
          />

          <Input
            label="Designation / Architectural Title"
            id="profile-designation"
            value={profileForm.designation}
            onChange={(e) => setProfileForm({ ...profileForm, designation: e.target.value })}
            placeholder="Enter designation or title"
          />

          <Input
            label="Mobile Number"
            id="profile-mobile"
            type="tel"
            isPhone={true}
            value={profileForm.mobile}
            onChange={(e) => setProfileForm({ ...profileForm, mobile: e.target.value })}
            placeholder="Enter 10-digit phone number"
          />

          <div className="form-actions-row">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setProfileModalOpen(false)}
              disabled={profileLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={profileLoading}
            >
              {profileLoading ? 'Saving...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
