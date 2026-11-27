import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
const mocks=vi.hoisted(()=>({fetch:vi.fn(),save:vi.fn()}));
vi.mock('../auth/AuthContext',()=>({useAuth:()=>({profile})}));
const profile={id:'driver'};
vi.mock('./api',()=>({fetchMyVehicle:mocks.fetch,upsertVehicle:mocks.save}));
import {VehicleFormPage} from './VehicleFormPage';
beforeEach(()=>{vi.clearAllMocks();mocks.fetch.mockResolvedValue({placa:'ABC-123',modelo:'Yaris',color:'Azul',asientos:4});mocks.save.mockResolvedValue(undefined);});
afterEach(cleanup);
function show(){return render(<MemoryRouter><VehicleFormPage/></MemoryRouter>);}
it('pide los números al editar un vehículo anterior y guarda ambos',async()=>{
 show();const license=await screen.findByLabelText('Número de licencia de conducir');const soat=screen.getByLabelText('Número de póliza del SOAT');
 expect((license as HTMLInputElement).required).toBe(true);expect((soat as HTMLInputElement).required).toBe(true);
 fireEvent.submit(screen.getByRole('button',{name:'Guardar vehículo'}).closest('form')!);
 expect(mocks.save).not.toHaveBeenCalled();expect(screen.getByText(/Indica tu número de licencia/)).toBeTruthy();
 fireEvent.change(license,{target:{value:'Q12345678'}});fireEvent.change(soat,{target:{value:'POL-12345'}});
 fireEvent.submit(screen.getByRole('button',{name:'Guardar vehículo'}).closest('form')!);
 await waitFor(()=>expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({licencia_numero:'Q12345678',soat_numero:'POL-12345'})));
 expect(await screen.findByText('Vehículo guardado.')).toBeTruthy();
});
it('recupera los números guardados para editarlos',async()=>{
 mocks.fetch.mockResolvedValue({placa:'ABC-123',modelo:'Yaris',color:'Azul',asientos:4,licencia_numero:'Q12345678',soat_numero:'POL-12345'});
 show();expect(await screen.findByDisplayValue('Q12345678')).toBeTruthy();expect(screen.getByDisplayValue('POL-12345')).toBeTruthy();
});
