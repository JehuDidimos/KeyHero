import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import "./LetterFallSpace.css";

interface LetterFallSpaceProp {
  letterArray: string[];
  ref?: Ref<LetterFallSpaceReset>
}

export interface LetterFallSpaceReset{
  resetFallingLetters: () => void;
}

export default function LetterFallSpace({letterArray, ref}: LetterFallSpaceProp) {

  const [letterList, setLetterList] = useState<string[]>([letterArray[0]]);
  const [letterIndex, setLetterIndex] = useState<number>(1);


  // useEffect(() => {
  //   resetFallingLetters()
  // },[letterArray])

    useEffect(() => {
    const timer = setTimeout(() => {
      const letter = letterArray.at(letterIndex)
      if(letter !== undefined){
        setLetterList((prev) => [...prev, letter])
        setLetterIndex((prev) => prev + 1);
      }
    }, 2000)
    return () => clearTimeout(timer);
  }, [letterArray, letterIndex])

  useImperativeHandle(ref, () => ({
    resetFallingLetters() {
      setLetterList(prev => prev.length > 1 ? prev.slice(1) : prev);
      //setLetterIndex(1)
    },
  }), []);

  return (
    <div className="letter-fall-space" aria-hidden="true">
      {/* Remount on each attempt to restart the CSS animation. */}
      {letterList?.map((nextLetter, index) => {
        return(
        <p className="falling-letter" key={index}>
          {nextLetter}
        </p>
        )
      })}
    </div>
  );
}
