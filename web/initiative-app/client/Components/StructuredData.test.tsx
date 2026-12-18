import * as React from "react";
import {fireEvent,render} from "@testing-library/react";
import {DefinitionEditor,StructuredData} from "./StructuredData";

test('editing a name keeps explicit zero, false, null, empty lists and extensions',()=>{
 const original={identity:{nom:'Avant'},stats:{force:0},extension:{enabled:false,missing:null,empty:[],free:'Texte'}};
 let result=original;
 const Harness=()=>{const [json,setJson]=React.useState(JSON.stringify(original));return <DefinitionEditor json={json} onChange={next=>{setJson(next);result=JSON.parse(next);}}/>;};
 const view=render(<Harness/>);
 fireEvent.change(view.getByLabelText('Nom'),{target:{value:'Après'}});
 expect(result).toEqual({...original,identity:{nom:'Après'}});
 expect(view.container.querySelector('pre,textarea[name="StatBlockJSON"]')).toBeNull();
});

test('whole-sheet paste imports unknown fields and does not steal a prose paste',()=>{
 let json='';
 const view=render(<DefinitionEditor json='{"identity":{"nom":"Avant"},"notes":"Texte"}' onChange={next=>json=next}/>);
 const root=view.getByLabelText('Champs de la fiche');
 fireEvent.paste(root,{clipboardData:{getData:()=>'{"identity":{"nom":"Importé"},"extension":{"zero":0,"off":false}}'}});
 expect(JSON.parse(json).extension).toEqual({zero:0,off:false});
 json='';
 fireEvent.paste(view.getByLabelText('Notes'),{clipboardData:{getData:()=> 'Un paragraphe ordinaire'}});
 expect(json).toBe('');
});

test('invalid input remains an invalid draft and exposes a readable error',()=>{
 const onChange=jest.fn();const view=render(<DefinitionEditor json='{}' onChange={onChange}/>);
 fireEvent.paste(view.getByLabelText('Champs de la fiche'),{clipboardData:{getData:()=>'{cassé'}});
 expect(onChange).toHaveBeenCalledWith('{cassé');expect(view.getByRole('alert').textContent).toContain('Fiche illisible');
});

test('structured values render human labels, including explicit false and unknown objects',()=>{
 const view=render(<StructuredData value={{inventoryItems:[{name:'Potion',quantite:0}],enabled:false,missing:null}}/>);
 expect(view.getByText('Objets du sac')).toBeTruthy();expect(view.getByText('Non')).toBeTruthy();expect(view.getByText('Non renseigné')).toBeTruthy();expect(view.getByText('0')).toBeTruthy();
});
