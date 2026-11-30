<?php

namespace App\Services;

use App\Exceptions\ApiException;
use App\Libraries\Transaction;
use App\Models\EvaluationAnswerModel;
use App\Models\EvaluationFormModel;
use App\Models\EvaluationQuestionModel;
use App\Models\EvaluationResponseModel;

/**
 * Evaluation forms, participant submissions and result summaries.
 */
class EvaluationService
{
    public function __construct()
    {
        helper('kitakit');
    }

    /**
     * @return array<string, mixed>|null
     */
    public function formForEvent(int $eventId): ?array
    {
        return (new EvaluationFormModel())->where('event_id', $eventId)->first();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function questions(int $formId): array
    {
        return (new EvaluationQuestionModel())->where('evaluation_form_id', $formId)
            ->orderBy('sort_order', 'ASC')
            ->orderBy('id', 'ASC')
            ->findAll();
    }

    /**
     * Why the form is not accepting answers, or null when it is open.
     *
     * @param array<string, mixed> $form
     */
    public function closedReason(array $form): ?string
    {
        $now = kitakit_now();

        return match (true) {
            ! (bool) $form['is_active']                                     => 'The evaluation form is not open yet.',
            ! empty($form['opens_at']) && $form['opens_at'] > $now           => 'The evaluation opens on ' . kitakit_format_datetime($form['opens_at']) . '.',
            ! empty($form['closes_at']) && $form['closes_at'] < $now         => 'The evaluation period has ended.',
            default                                                          => null,
        };
    }

    public function hasResponded(int $formId, int $registrationId): bool
    {
        return (new EvaluationResponseModel())->where('evaluation_form_id', $formId)
            ->where('registration_id', $registrationId)
            ->countAllResults() > 0;
    }

    public function responseCount(int $formId): int
    {
        return (new EvaluationResponseModel())->where('evaluation_form_id', $formId)->countAllResults();
    }

    /**
     * Validates and stores a participant's answers.
     *
     * $answers may be either
     *   [{"question_id": 1, "value": 5}, {"question_id": 2, "value": "Great!"}]
     * or a map {"1": 5, "2": "Great!"}. "rating_value"/"text_value" keys are also accepted.
     *
     * @param array<string, mixed>       $form
     * @param array<string, mixed>       $registration
     * @param array<int|string, mixed>   $answers
     *
     * @return array<string, mixed> evaluation_responses row
     */
    public function submit(array $form, array $registration, array $answers): array
    {
        if ($registration['status'] !== 'confirmed') {
            throw ApiException::unprocessable('Only confirmed participants can answer the evaluation.');
        }
        if (($reason = $this->closedReason($form)) !== null) {
            throw ApiException::unprocessable($reason);
        }
        if ($this->hasResponded((int) $form['id'], (int) $registration['id'])) {
            throw ApiException::conflict('You have already submitted this evaluation. Thank you!');
        }

        $questions = $this->questions((int) $form['id']);
        if ($questions === []) {
            throw ApiException::unprocessable('This evaluation has no questions yet.');
        }

        $values = $this->normalizeAnswers($answers);
        $known  = array_column($questions, null, 'id');
        $errors = [];

        foreach (array_keys($values) as $questionId) {
            if (! isset($known[$questionId])) {
                $errors["answers.{$questionId}"] = 'Unknown question.';
            }
        }

        $rows = [];
        foreach ($questions as $question) {
            $qid   = (int) $question['id'];
            $value = $values[$qid] ?? null;
            $empty = $value === null || (is_string($value) && trim($value) === '');

            if ($empty) {
                if ((bool) $question['is_required']) {
                    $errors["answers.{$qid}"] = 'This question is required.';
                }

                continue;
            }

            if ($question['type'] === 'rating') {
                $scale = max(1, (int) $question['rating_scale']);
                if (! is_numeric($value) || (int) $value != $value || (int) $value < 1 || (int) $value > $scale) {
                    $errors["answers.{$qid}"] = "Choose a rating from 1 to {$scale}.";

                    continue;
                }
                $rows[] = ['evaluation_question_id' => $qid, 'rating_value' => (int) $value, 'text_value' => null];
            } else {
                $text = trim((string) $value);
                if (mb_strlen($text) > 5000) {
                    $errors["answers.{$qid}"] = 'Please keep your answer under 5,000 characters.';

                    continue;
                }
                $rows[] = ['evaluation_question_id' => $qid, 'rating_value' => null, 'text_value' => $text];
            }
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        $responses = new EvaluationResponseModel();

        $responseId = Transaction::run(function () use ($responses, $form, $registration, $rows): int {
            $responseId = (int) $responses->insert([
                'evaluation_form_id' => $form['id'],
                'registration_id'    => $registration['id'],
                'submitted_at'       => kitakit_now(),
            ], true);

            $answersModel = new EvaluationAnswerModel();
            foreach ($rows as $row) {
                $answersModel->insert($row + ['evaluation_response_id' => $responseId]);
            }

            return $responseId;
        });

        return $responses->find($responseId);
    }

    /**
     * Averages and distributions for rating questions, collected answers for text questions.
     *
     * @return list<array<string, mixed>>
     */
    public function summary(int $formId): array
    {
        $db      = db_connect();
        $summary = [];

        foreach ($this->questions($formId) as $question) {
            $item = [
                'question_id'   => (int) $question['id'],
                'question_text' => $question['question_text'],
                'type'          => $question['type'],
            ];

            if ($question['type'] === 'rating') {
                $scale = (int) $question['rating_scale'];
                $rows  = $db->table('evaluation_answers')
                    ->select('rating_value, COUNT(*) AS total')
                    ->where('evaluation_question_id', $question['id'])
                    ->where('rating_value !=', null)
                    ->groupBy('rating_value')
                    ->get()->getResultArray();

                $distribution = array_fill_keys(range(1, max(1, $scale)), 0);
                $count = $sum = 0;
                foreach ($rows as $row) {
                    $distribution[(int) $row['rating_value']] = (int) $row['total'];
                    $count += (int) $row['total'];
                    $sum   += (int) $row['rating_value'] * (int) $row['total'];
                }

                $item += [
                    'rating_scale' => $scale,
                    'responses'    => $count,
                    'average'      => $count > 0 ? round($sum / $count, 2) : null,
                    'distribution' => $distribution,
                ];
            } else {
                $texts = $db->table('evaluation_answers')
                    ->select('text_value')
                    ->where('evaluation_question_id', $question['id'])
                    ->where('text_value !=', '')
                    ->orderBy('id', 'DESC')
                    ->limit(500)
                    ->get()->getResultArray();

                $item += [
                    'responses' => count($texts),
                    'answers'   => array_column($texts, 'text_value'),
                ];
            }

            $summary[] = $item;
        }

        return $summary;
    }

    /**
     * @param array<int|string, mixed> $answers
     *
     * @return array<int, mixed> question id => value
     */
    private function normalizeAnswers(array $answers): array
    {
        $values = [];

        if (array_is_list($answers)) {
            foreach ($answers as $answer) {
                if (! is_array($answer) || ! isset($answer['question_id'])) {
                    continue;
                }
                $values[(int) $answer['question_id']] = $answer['value']
                    ?? $answer['rating_value']
                    ?? $answer['text_value']
                    ?? null;
            }

            return $values;
        }

        foreach ($answers as $questionId => $value) {
            $values[(int) $questionId] = is_array($value) ? ($value['value'] ?? null) : $value;
        }

        return $values;
    }
}
