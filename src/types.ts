export interface GreenBean { id:string; name:string; origin:string; process:string; weightLbs:number; costPerLb:number; notes:string; purchaseDate:any; }
export interface RoastedBean { id:string; name:string; weightLbs:number; lastRoastDate:any; }
export interface RoastSession { id:string; beanId:string; beanName:string; date:any; batchCount:number; totalGreenWeight:number; totalRoastedWeight:number; shrinkage:number; profileName:string; notes:string; }
export interface RoastProfile { id:string; name:string; chargeTemp:string; description:string; }
export type TabType = 'dashboard'|'green_inventory'|'roasted_inventory'|'sessions'|'profiles'|'settings';
export type ModalType = 'addBean'|'logSession'|'addProfile'|'analysis'|null;
