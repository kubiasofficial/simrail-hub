export interface ReleaseDownload {tag:string;publishedAt:string;prerelease:boolean;setup:number;portable:number}
export interface DownloadStats {releases:ReleaseDownload[];setup:number;portable:number;updatedAt:number;complete:boolean}
export interface AdminDownloadStatus {data:DownloadStats|null;error:string|null;retryAt:number|null}
