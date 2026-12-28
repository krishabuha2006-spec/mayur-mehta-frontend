import React, { useState, useEffect, useCallback } from 'react';
import { Download, RefreshCw, FileSpreadsheet, Package, Camera, XCircle } from 'lucide-react';
import { reportService } from '../../services/reportService';
import { extractErrorMessage } from '../../utils/errorHandler';
import '../site/SiteManagementPage.css';

const getId = (item) => item?._id || item?.id || '';

export function FullReportsExportsPanel() {
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [upcomingTasks, setUpcomingTasks] = useState(null);
  const [storageRep, setStorageRep] = useState(null);
  const [siteVisitsRep, setSiteVisitsRep] = useState(null);
  const [sitePhotosRep, setSitePhotosRep] = useState(null);
  const [exportJobs, setExportJobs] = useState([]);
  const [jobStatusDetail, setJobStatusDetail] = useState(null);
  const [packFormat, setPackFormat] = useState('PDF');
  const [dataExports, setDataExports] = useState([]);
  const [dataCatalog, setDataCatalog] = useState(null);
  const [dataStatusDetail, setDataStatusDetail] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ut, st, sv, sp, jobs, dExps, dCat] = await Promise.all([
        reportService.getUpcomingTasksReport().catch(() => null),
        reportService.getStorageReport().catch(() => null),
        reportService.getSiteVisitsReport().catch(() => null),
        reportService.getSitePhotosReport().catch(() => null),
        reportService.getExportJobs().catch(() => []),
        reportService.getDataExports().catch(() => []),
        reportService.getDataExportCatalog().catch(() => null)
      ]);
      setUpcomingTasks(ut);
      setStorageRep(st);
      setSiteVisitsRep(sv);
      setSitePhotosRep(sp);
      setExportJobs(Array.isArray(jobs) ? jobs : []);
      setDataExports(Array.isArray(dExps) ? dExps : []);
      setDataCatalog(dCat);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runAction = async (fn, successMsg) => {
    try {
      await fn();
      if (successMsg) setNotice(successMsg);
      await loadAll();
    } catch (err) {
      setNotice(extractErrorMessage(err, 'Action failed'));
    }
  };

  return (
    <section className="sm-card" style={{ marginTop: 22 }}>
      <div className="sm-card-head">
        <div>
          <h2>Full Reports &amp; Export Jobs</h2>
          <p style={{ margin: '3px 0 0', fontSize: 12.5, color: '#7B6F62' }}>
            Upcoming tasks, storage, site visits/photos reports, consolidated packs &amp; async export jobs.
          </p>
        </div>
        <div className="sm-actions">
          <select className="sm-select" value={packFormat} onChange={(e) => setPackFormat(e.target.value)} style={{ height: 34 }}>
            <option value="PDF">PDF</option>
            <option value="XLSX">XLSX</option>
          </select>
          <button
            type="button"
            className="sm-btn is-primary is-sm"
            onClick={() => runAction(() => reportService.requestReportPack({ format: packFormat }), `Report pack (${packFormat}) requested.`)}
          >
            <Package size={13} /> Request Pack
          </button>
          <button
            type="button"
            className="sm-btn is-sm"
            onClick={() => runAction(() => reportService.requestSitePhotoSheet({}), 'Site photo sheet PDF requested.')}
          >
            <Camera size={13} /> Photo Sheet PDF
          </button>
          <button type="button" className="sm-btn is-sm" onClick={loadAll} disabled={loading}>
            <RefreshCw size={13} /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div className="sm-banner" role="status">
          <span>{notice}</span>
          <button type="button" className="sm-btn is-sm" onClick={() => setNotice('')}>Dismiss</button>
        </div>
      )}

      <div className="sm-kpi-grid">
        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Upcoming Tasks Report</div>
          <div className="sm-actions" style={{ marginTop: 8 }}>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportUpcomingTasksReport({}, 'csv')}>
              <Download size={12} /> CSV
            </button>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportUpcomingTasksReport({}, 'xlsx')}>
              <FileSpreadsheet size={12} /> XLSX
            </button>
          </div>
          <div className="sm-row-meta" style={{ marginTop: 6 }}>
            Count: {upcomingTasks?.total ?? upcomingTasks?.tasks?.length ?? 0}
          </div>
        </div>

        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Storage Report</div>
          <div className="sm-actions" style={{ marginTop: 8 }}>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportStorageReport({}, 'csv')}>
              <Download size={12} /> CSV
            </button>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportStorageReport({}, 'xlsx')}>
              <FileSpreadsheet size={12} /> XLSX
            </button>
          </div>
          <div className="sm-row-meta" style={{ marginTop: 6 }}>
            Files: {storageRep?.totalFiles ?? storageRep?.filesCount ?? 0}
          </div>
        </div>

        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Site Visits Report</div>
          <div className="sm-actions" style={{ marginTop: 8 }}>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportSiteVisitsReport({}, 'csv')}>
              <Download size={12} /> CSV
            </button>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportSiteVisitsReport({}, 'xlsx')}>
              <FileSpreadsheet size={12} /> XLSX
            </button>
          </div>
          <div className="sm-row-meta" style={{ marginTop: 6 }}>
            Visits: {siteVisitsRep?.total ?? siteVisitsRep?.visits?.length ?? 0}
          </div>
        </div>

        <div className="sm-kpi-card">
          <div className="sm-kpi-label">Site Photos Report</div>
          <div className="sm-actions" style={{ marginTop: 8 }}>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportSitePhotosReport({}, 'csv')}>
              <Download size={12} /> CSV
            </button>
            <button type="button" className="sm-btn is-sm" onClick={() => reportService.exportSitePhotosReport({}, 'xlsx')}>
              <FileSpreadsheet size={12} /> XLSX
            </button>
          </div>
          <div className="sm-row-meta" style={{ marginTop: 6 }}>
            Photos: {sitePhotosRep?.total ?? sitePhotosRep?.photos?.length ?? 0}
          </div>
        </div>
      </div>

      <div>
        <h3 style={{ fontSize: 13.5, margin: '8px 0' }}>Export Jobs ({exportJobs.length})</h3>
        {exportJobs.length === 0 ? (
          <div className="sm-empty">No background export jobs queued yet.</div>
        ) : (
          <div className="sm-list">
            {exportJobs.map((job) => {
              const jid = getId(job);
              return (
                <div key={jid} className="sm-row-card">
                  <div className="sm-row-top">
                    <span className="sm-row-title">{job.type || job.name || `Export Job ${jid}`}</span>
                    <div className="sm-actions">
                      <span className="sm-badge">{job.status || 'PENDING'}</span>
                      <button
                        type="button"
                        className="sm-btn is-sm"
                        onClick={() => reportService.getExportJobStatus(jid).then(setJobStatusDetail).catch(() => { })}
                      >
                        Status
                      </button>
                      <button
                        type="button"
                        className="sm-btn is-primary is-sm"
                        onClick={() => reportService.downloadExportJob(jid, job.fileName || `export-${jid}`)}
                      >
                        <Download size={12} /> Download
                      </button>
                      <button
                        type="button"
                        className="sm-btn is-danger is-sm"
                        onClick={() => runAction(() => reportService.cancelExportJob(jid), 'Export job cancelled.')}
                      >
                        <XCircle size={12} /> Cancel
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {jobStatusDetail && (
          <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto', marginTop: 8 }}>
            {JSON.stringify(jobStatusDetail, null, 2)}
          </pre>
        )}
      </div>

      {/* Company Data Export (Owner Only ZIP) */}
      <div style={{ borderTop: '1px solid #E8E3DB', paddingTop: 14, marginTop: 6 }}>
        <div className="sm-card-head">
          <div>
            <h3>Company Data Export (ZIP)</h3>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#7B6F62' }}>
              Request full company archive ZIP (Owner only), inspect catalog &amp; download completed exports.
            </p>
          </div>
          <button
            type="button"
            className="sm-btn is-primary is-sm"
            onClick={() => runAction(() => reportService.requestDataExport({}), 'Company data export ZIP requested.')}
          >
            <Package size={13} /> Request Data Export
          </button>
        </div>
        {dataCatalog && (
          <div className="sm-row-meta" style={{ margin: '8px 0' }}>
            Catalog modules: {Array.isArray(dataCatalog?.modules) ? dataCatalog.modules.join(', ') : (Array.isArray(dataCatalog) ? dataCatalog.length : 'Loaded')}
          </div>
        )}
        {dataExports.length === 0 ? (
          <div className="sm-empty">No company data export jobs yet.</div>
        ) : (
          <div className="sm-list">
            {dataExports.map((exp) => {
              const eid = getId(exp);
              return (
                <div key={eid} className="sm-row-card">
                  <div className="sm-row-top">
                    <span className="sm-row-title">{exp.name || `Data Export ${eid}`}</span>
                    <div className="sm-actions">
                      <span className="sm-badge">{exp.status || 'PENDING'}</span>
                      <button
                        type="button"
                        className="sm-btn is-sm"
                        onClick={() => reportService.getDataExportStatus(eid).then(setDataStatusDetail).catch(() => { })}
                      >
                        Status
                      </button>
                      <button
                        type="button"
                        className="sm-btn is-primary is-sm"
                        onClick={() => reportService.downloadDataExportZip(eid, `company-data-export-${eid}.zip`)}
                      >
                        <Download size={12} /> Download ZIP
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {dataStatusDetail && (
          <pre style={{ fontSize: 11, background: '#FAF8F5', padding: 8, borderRadius: 8, overflowX: 'auto', marginTop: 8 }}>
            {JSON.stringify(dataStatusDetail, null, 2)}
          </pre>
        )}
      </div>
    </section>
  );
}

export default FullReportsExportsPanel;
