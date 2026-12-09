import type {Row} from './engine';
export const sample: Row[] = Array.from({length:50},(_,i)=>({customer_id:String(1001+i),name:i===7?'':`Customer ${i+1}`,email:i===5?'bad-email':i===9?'':`customer${i+1}@example.com`,phone:i===11?'123':`+1 415 555 ${String(1000+i).slice(-4)}`,signup_date:i===13?'31/02/2024':`2024-${String(i%12+1).padStart(2,'0')}-15`,age:i===16?'unknown':String(21+i%49),city:['Austin','Seattle','Boston','Denver'][i%4]}));
sample[20]={...sample[19]};
