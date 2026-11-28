export interface StationBoardRow {
 id:string;number:string;category:string|null;origin:string|null;destination:string|null;
 time:string;timeSod:number;dayOffset:number;platform:string|null;track:string|null;
 /** No fleet-wide observed arrivals are supplied by the public timetable endpoint. */
 delaySeconds:number|null;
}
export interface StationBoardSnapshot {
 serverCode:string;station:string;serverSod:number|null;clockAt:number|null;
 fetchedAt:number;timetableAt:number;stale:boolean;notes:string[];
 arrivals:StationBoardRow[];departures:StationBoardRow[];
}
