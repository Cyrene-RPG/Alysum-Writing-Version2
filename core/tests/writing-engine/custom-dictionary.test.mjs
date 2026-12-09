import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanWords,dictionaryKey,scanSpelling,normalizeWord,saveWords,loadWords} from '../../writing-engine/dictionaries/custom-dictionary.js';
test('custom spellings preserve display casing and reject phrases',()=>{assert.deepEqual(cleanWords(['Eldrath','eldrath',' two words ','Va’ren']),['Eldrath',"Va'ren"]);assert.equal(normalizeWord('a b'),null);});
test('personal and book dictionaries are isolated by account and scope',()=>{assert.notEqual(dictionaryKey('a',null),dictionaryKey('b',null));assert.notEqual(dictionaryKey('a',null),dictionaryKey('a','personal'));assert.notEqual(dictionaryKey('a','x'),dictionaryKey('a','y'));});
test('review accepts custom names and compounds, reports unique unknown words',()=>{const result=scanSpelling("Eldrath eldrath Va’ren well-known mistkae mistkae",['Eldrath',"Va'ren"],{check:w=>['well','known'].includes(w)});assert.deepEqual(result.words,[{word:'mistkae',count:2}]);});
test('dictionary storage round trip and no mutation on storage failure',()=>{const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};saveWords(storage,'x',['Eldrath','eldrath']);assert.deepEqual(loadWords(storage,'x'),['Eldrath']);assert.throws(()=>saveWords({setItem(){throw Error('quota')}},'x',['other']));assert.deepEqual(loadWords(storage,'x'),['Eldrath']);});
